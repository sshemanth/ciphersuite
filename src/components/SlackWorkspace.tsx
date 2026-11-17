import React, {
  useState,
  useEffect,
  useRef,
  useCallback,
  useMemo,
  type FC,
  type KeyboardEvent,
  type ChangeEvent,
} from 'react';
import {
  Hash,
  Lock,
  Plus,
  Search,
  Star,
  Send,
  Paperclip,
  Smile,
  MoreVertical,
  CornerDownRight,
  Pin,
  Trash2,
  Edit2,
  X,
  FileText,
  FileSpreadsheet,
  Download,
  Check,
  Circle,
  MessageSquare,
  Users,
  ChevronDown,
  ChevronRight,
  Maximize2,
  Sparkles,
  ArrowRight,
  Bold,
  Italic,
  Code,
  Link,
  List,
  Quote,
  Eye,
} from 'lucide-react';
import {
  rcClient,
  type RCMessage,
  type RCRoom,
  type RCUser,
  type RCUserStatus,
  type RCAttachment,
  type DDPMessageEvent,
  type DDPTypingEvent,
  type DDPUserPresenceEvent,
} from '../utils/rocketChatFullClient';
import { formatNotificationTime, parseTimestamp } from '../utils/format';
import type { Company, UserProfile } from '../types/bizsuite';

interface SlackWorkspaceProps {
  user: UserProfile;
  company: Company;
}

const COMMON_EMOJIS = ['👍', '❤️', '🎉', '🚀', '🔥', '👀', '✅', '👏', '💡', '⚡', '🤝', '😂'];

export const SlackWorkspace: FC<SlackWorkspaceProps> = ({ user, company }) => {
  // ── State ─────────────────────────────────────────────────────────────
  const [rooms, setRooms] = useState<RCRoom[]>([]);
  const [activeRoomId, setActiveRoomId] = useState<string>('');
  const [messages, setMessages] = useState<RCMessage[]>([]);
  const [loadingMessages, setLoadingMessages] = useState<boolean>(true);
  const [connected, setConnected] = useState<boolean>(false);
  const [chatError, setChatError] = useState('');

  // User presence & profile
  const [userStatus, setUserStatus] = useState<RCUserStatus>('online');
  const [statusDropdownOpen, setStatusDropdownOpen] = useState(false);
  const [allUsers, setAllUsers] = useState<RCUser[]>([]);

  // Sections collapse
  const [starredOpen, setStarredOpen] = useState(true);
  const [channelsOpen, setChannelsOpen] = useState(true);
  const [dmsOpen, setDmsOpen] = useState(true);

  // Active Thread Drawer
  const [activeThreadParent, setActiveThreadParent] = useState<RCMessage | null>(null);
  const [threadMessages, setThreadMessages] = useState<RCMessage[]>([]);
  const [rightDrawerMode, setRightDrawerMode] = useState<'thread' | 'details' | null>(null);

  // Search & Filter
  const [inChannelSearchQuery, setInChannelSearchQuery] = useState('');
  const [showInChannelSearch, setShowInChannelSearch] = useState(false);
  const [quickSwitcherOpen, setQuickSwitcherOpen] = useState(false);
  const [quickSwitcherQuery, setQuickSwitcherQuery] = useState('');
  const [quickSwitcherIndex, setQuickSwitcherIndex] = useState(0);

  // Modals
  const [createChannelModalOpen, setCreateChannelModalOpen] = useState(false);
  const [newChannelName, setNewChannelName] = useState('');
  const [newChannelTopic, setNewChannelTopic] = useState('');
  const [newChannelIsPrivate, setNewChannelIsPrivate] = useState(false);
  const [newChannelMembers, setNewChannelMembers] = useState<string[]>([]);

  const [newDmModalOpen, setNewDmModalOpen] = useState(false);
  const [dmSearchQuery, setDmSearchQuery] = useState('');

  // Lightbox Preview for Images
  const [lightboxImageUrl, setLightboxImageUrl] = useState<string | null>(null);

  // Typing indicators: Map of username -> boolean
  const [typingUsers, setTypingUsers] = useState<Set<string>>(new Set());
  const typingTimeoutRef = useRef<any>(null);

  // Main Composer State
  const sendingRef = useRef(false);
  const [isSending, setIsSending] = useState(false);
  const [newMessageCount, setNewMessageCount] = useState(0);
  const [composerText, setComposerText] = useState('');
  const [composerAttachments, setComposerAttachments] = useState<File[]>([]);
  const [composerEmojiPickerOpen, setComposerEmojiPickerOpen] = useState(false);
  const [mentionSuggestions, setMentionSuggestions] = useState<RCUser[]>([]);
  const [mentionIndex, setMentionIndex] = useState(0);
  const composerInputRef = useRef<HTMLTextAreaElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Thread Composer State
  const [threadComposerText, setThreadComposerText] = useState('');
  const threadMessagesEndRef = useRef<HTMLDivElement>(null);

  // Editing message state
  const [editingMessageId, setEditingMessageId] = useState<string | null>(null);
  const [editingMessageText, setEditingMessageText] = useState('');

  // Message scroll anchor
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const followMessages = useRef(true);

  // ── Synchronize User into Client ──────────────────────────────────────
  useEffect(() => {
    rcClient.setCurrentUser({
      _id: user.id,
      username: user.email,
      name: user.fullName,
      status: userStatus,
      roles: [user.role],
    }, company.id);
  }, [user, userStatus, company.id]);

  // ── Fetch Rooms & Initial Setup ───────────────────────────────────────
  const refreshRoomsList = useCallback(async () => {
    try {
      const fetched = await rcClient.getRooms();
      setRooms(fetched);
      setActiveRoomId(current => fetched.some(r => r._id === current) ? current : fetched[0]?._id || '');
    } catch (err) {
      console.error('Failed to fetch rooms', err);
    }
  }, [company.id, user.id]);

  const refreshUsersList = useCallback(async () => {
    try {
      const users = await rcClient.getAllUsers();
      setAllUsers(users);
    } catch (err) {
      console.error('Failed to fetch users', err);
    }
  }, [company.id, user.id]);

  useEffect(() => {
    setRooms([]); setMessages([]); setAllUsers([]); setActiveRoomId('');
    rcClient.onError = setChatError;
    void refreshRoomsList();
    void refreshUsersList();
    const timer = setInterval(() => { void refreshRoomsList(); void refreshUsersList(); }, 5000);
    return () => { clearInterval(timer); rcClient.onError = null; };
  }, [refreshRoomsList, refreshUsersList]);

  // ── Real-time DDP Event Listeners ─────────────────────────────────────
  useEffect(() => {
    const unsubMsg = rcClient.onMessage((evt: DDPMessageEvent) => {
      if (evt.roomId === activeRoomId) {
        if (evt.action === 'insert') {
          if (!followMessages.current && evt.message.u._id !== user.id && !evt.message.tmid) setNewMessageCount(count => count + 1);
          // If it's a thread reply, update parent reply count if present
          if (evt.message.tmid) {
            if (activeThreadParent?._id === evt.message.tmid) {
              setThreadMessages((prev) => {
                if (prev.some((m) => m._id === evt.message._id)) return prev;
                return [...prev, evt.message];
              });
            }
          } else {
            setMessages((prev) => {
              // Deduplicate if already present optimistically
              if (prev.some((m) => m._id === evt.message._id)) {
                return prev.map((m) => (m._id === evt.message._id ? evt.message : m));
              }
              return [...prev, evt.message];
            });
          }
        } else if (evt.action === 'update') {
          setMessages((prev) =>
            prev.map((m) => (m._id === evt.message._id ? evt.message : m))
          );
          if (activeThreadParent?._id === evt.message._id) {
            setActiveThreadParent(evt.message);
          }
          setThreadMessages((prev) =>
            prev.map((m) => (m._id === evt.message._id ? evt.message : m))
          );
        } else if (evt.action === 'delete') {
          setMessages((prev) => prev.filter((m) => m._id !== evt.message._id));
          setThreadMessages((prev) => prev.filter((m) => m._id !== evt.message._id));
        }
      }
    });

    const unsubTyping = rcClient.onTyping((evt: DDPTypingEvent) => {
      if (evt.roomId === activeRoomId) {
        setTypingUsers((prev) => {
          const next = new Set(prev);
          if (evt.isTyping) {
            next.add(evt.username);
          } else {
            next.delete(evt.username);
          }
          return next;
        });
      }
    });

    const unsubPresence = rcClient.onPresence((evt: DDPUserPresenceEvent) => {
      setAllUsers((prev) =>
        prev.map((u) => (u._id === evt.userId ? { ...u, status: evt.status } : u))
      );
      setRooms((prev) =>
        prev.map((r) =>
          r.dmUserId === evt.userId ? { ...r, dmStatus: evt.status } : r
        )
      );
    });

    const unsubConn = rcClient.onConnectionChange((status: boolean) => {
      setConnected(status);
    });

    return () => {
      unsubMsg();
      unsubTyping();
      unsubPresence();
      unsubConn();
    };
  }, [activeRoomId, activeThreadParent]);

  // ── Load Active Room Messages ─────────────────────────────────────────
  useEffect(() => {
    if (!activeRoomId) { setLoadingMessages(false); return; }
    let isMounted = true;
    setLoadingMessages(true);
    try { setComposerText(sessionStorage.getItem(`rc_draft_${company.id}_${user.id}_${activeRoomId}`) || ''); } catch { setComposerText(''); }
    setMessages([]);
    setTypingUsers(new Set());
    rcClient.subscribeRoom(activeRoomId);

    rcClient
      .getRoomMessages(activeRoomId, 100)
      .then((msgs: RCMessage[]) => {
        if (!isMounted) return;
        setMessages(msgs);
        setLoadingMessages(false);
      })
      .catch((err: unknown) => {
        console.error('Failed to load room messages', err);
        if (isMounted) setLoadingMessages(false);
      });

    return () => {
      isMounted = false;
      rcClient.unsubscribeRoom(activeRoomId);
      if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
    };
  }, [activeRoomId]);

  // Auto scroll messages to bottom on new message
  useEffect(() => {
    if (!loadingMessages && followMessages.current) {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, loadingMessages]);

  useEffect(() => {
    threadMessagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [threadMessages]);

  // Global Keyboard Shortcuts (⌘K / Ctrl+K)
  useEffect(() => {
    const handleKeyDown = (e: globalThis.KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setQuickSwitcherOpen((prev) => !prev);
        setQuickSwitcherQuery('');
        setQuickSwitcherIndex(0);
      }
      if (e.key === 'Escape') {
        setQuickSwitcherOpen(false);
        setComposerEmojiPickerOpen(false);
        setLightboxImageUrl(null);
        setMentionSuggestions([]);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  // ── Room Selection ───────────────────────────────────────────────────
  const activeRoom = useMemo(() => {
    return rooms.find((r) => r._id === activeRoomId) || rooms[0] || null;
  }, [rooms, activeRoomId]);

  useEffect(() => {
    const open = (event?: Event) => {
      const pending = sessionStorage.getItem(`chat-open-${company.id}`);
      const roomId = (event as CustomEvent | undefined)?.detail?.roomId || pending;
      if (roomId) { sessionStorage.removeItem(`chat-open-${company.id}`); selectRoom(roomId); }
    };
    open(); window.addEventListener('chat-open', open);
    return () => window.removeEventListener('chat-open', open);
  }, [company.id]);

  const selectRoom = (roomId: string) => {
    if (activeRoomId && composerText) {
      try {
        sessionStorage.setItem(`rc_draft_${company.id}_${user.id}_${activeRoomId}`, composerText);
      } catch {
        // ignore
      }
    }
    followMessages.current = true;
    setNewMessageCount(0);
    setActiveRoomId(roomId);
    setRooms(prev => prev.map(room => room._id === roomId ? {...room,unread:0,alert:false} : room));
    if (document.visibilityState === 'visible') void rcClient.markRoomRead(roomId).catch(() => {});
    setRightDrawerMode(null);
    setActiveThreadParent(null);
    setInChannelSearchQuery('');
    setShowInChannelSearch(false);
    try {
      const saved = sessionStorage.getItem(`rc_draft_${company.id}_${user.id}_${roomId}`) || '';
      setComposerText(saved);
    } catch {
      setComposerText('');
    }
  };

  // ── Status Changing ──────────────────────────────────────────────────
  const handleSetStatus = async (status: RCUserStatus) => {
    setUserStatus(status);
    setStatusDropdownOpen(false);
    await rcClient.setStatus(status).catch(() => {});
  };

  // ── Star Toggle ──────────────────────────────────────────────────────
  const toggleStar = async (roomId: string, e?: React.MouseEvent) => {
    e?.stopPropagation();
    const target = rooms.find((r) => r._id === roomId);
    if (!target) return;
    const nextStarred = !target.isStarred;
    setRooms((prev) =>
      prev.map((r) => (r._id === roomId ? { ...r, isStarred: nextStarred } : r))
    );
    await rcClient.starRoom(roomId, nextStarred).catch(() => { setRooms(prev => prev.map(r => r._id === roomId ? { ...r, isStarred: !nextStarred } : r)); });
  };

  // ── Composer & Mentions Autocomplete ─────────────────────────────────
  const handleComposerChange = (e: ChangeEvent<HTMLTextAreaElement>) => {
    const val = e.target.value;
    setComposerText(val);
    try { sessionStorage.setItem(`rc_draft_${company.id}_${user.id}_${activeRoomId}`, val); } catch { /* Storage can be unavailable in private browsing. */ }

    // Send typing event
    const username = user.email;
    rcClient.sendTyping(activeRoomId, username, true);
    if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
    typingTimeoutRef.current = setTimeout(() => {
      rcClient.sendTyping(activeRoomId, username, false);
    }, 2500);

    // Check for @mention
    const cursor = e.target.selectionStart;
    const textBeforeCursor = val.slice(0, cursor);
    const mentionMatch = textBeforeCursor.match(/@(\w*)$/);
    if (mentionMatch) {
      const q = mentionMatch[1].toLowerCase();
      const matches = allUsers.filter(
        (u) =>
          u.username.toLowerCase().includes(q) ||
          u.name.toLowerCase().includes(q)
      );
      setMentionSuggestions(matches.slice(0, 5));
      setMentionIndex(0);
    } else {
      setMentionSuggestions([]);
    }
  };

  const insertMention = (userToInsert: RCUser) => {
    if (!composerInputRef.current) return;
    const cursor = composerInputRef.current.selectionStart;
    const textBeforeCursor = composerText.slice(0, cursor);
    const textAfterCursor = composerText.slice(cursor);
    const mentionMatch = textBeforeCursor.match(/@(\w*)$/);
    if (mentionMatch) {
      const startIndex = mentionMatch.index!;
      const newText =
        composerText.slice(0, startIndex) +
        `@${userToInsert.username} ` +
        textAfterCursor;
      setComposerText(newText);
      setMentionSuggestions([]);
      composerInputRef.current.focus();
    }
  };

  // ── Send Message ──────────────────────────────────────────────────────
  const handleSendMessage = async () => {
    if (sendingRef.current || !activeRoomId || (!composerText.trim() && composerAttachments.length === 0)) return;
    sendingRef.current = true; setIsSending(true);
    followMessages.current = true; setNewMessageCount(0);

    const currentText = composerText;
    const currentFiles = [...composerAttachments];
    setComposerText('');
    setComposerAttachments([]);
    setComposerEmojiPickerOpen(false);
    rcClient.sendTyping(activeRoomId, user.email, false);

    try {
      // 1. If files are attached, upload them first
      for (const file of currentFiles) {
        await rcClient.uploadFile(
          activeRoomId,
          file,
          file.name
        );
      }

      // 2. Post text message or caption (never drop text when files are uploaded)
      if (currentText.trim()) {
        await rcClient.postMessage(activeRoomId, currentText.trim());
      }

      try {
        sessionStorage.removeItem(`rc_draft_${company.id}_${user.id}_${activeRoomId}`);
      } catch {
        // ignore
      }
    } catch (err) {
      setChatError(err instanceof Error ? err.message : 'Message could not be sent.');
      console.error('Failed to post message', err);
      // Restore draft on error so user work is never lost
      setComposerText(currentText);
      setComposerAttachments(currentFiles);
    } finally { sendingRef.current = false; setIsSending(false); }
  };

  const handleComposerKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (mentionSuggestions.length > 0) {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setMentionIndex((prev) => (prev + 1) % mentionSuggestions.length);
        return;
      }
      if (e.key === 'ArrowUp') {
        e.preventDefault();
        setMentionIndex((prev) =>
          prev === 0 ? mentionSuggestions.length - 1 : prev - 1
        );
        return;
      }
      if (e.key === 'Enter' || e.key === 'Tab') {
        e.preventDefault();
        insertMention(mentionSuggestions[mentionIndex]);
        return;
      }
      if (e.key === 'Escape') {
        e.preventDefault();
        setMentionSuggestions([]);
        return;
      }
    }

    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      void handleSendMessage();
    }
  };

  // ── Thread Handling ───────────────────────────────────────────────────
  const openThread = async (msg: RCMessage) => {
    setActiveThreadParent(msg);
    setRightDrawerMode('thread');
    try {
      const replies = await rcClient.getThreadMessages(msg._id);
      setThreadMessages(replies);
    } catch (err) {
      console.error('Failed to fetch thread replies', err);
    }
  };

  const handleSendThreadReply = async () => {
    if (!threadComposerText.trim() || !activeThreadParent) return;
    const replyText = threadComposerText.trim();
    setThreadComposerText('');

    try {
      await rcClient.postMessage(activeRoomId, replyText, activeThreadParent._id);
    } catch (err) {
      setThreadComposerText(replyText);
      console.error('Failed to post thread reply', err);
    }
  };

  // ── Reaction Toggle ───────────────────────────────────────────────────
  const handleToggleReaction = async (messageId: string, emoji: string) => {
    const username = user.email;
    const targetMsg = messages.find((m) => m._id === messageId);
    const existingReactions = targetMsg?.reactions || {};
    const hasReacted = existingReactions[emoji]?.usernames.includes(username);

    // Optimistic Update (<15ms)
    setMessages((prev) =>
      prev.map((m) => {
        if (m._id !== messageId) return m;
        const nextReactions = { ...(m.reactions || {}) };
        if (hasReacted) {
          const filtered = (nextReactions[emoji]?.usernames || []).filter(
            (u) => u !== username
          );
          if (filtered.length === 0) {
            delete nextReactions[emoji];
          } else {
            nextReactions[emoji] = { usernames: filtered };
          }
        } else {
          const currentList = nextReactions[emoji]?.usernames || [];
          nextReactions[emoji] = { usernames: [...currentList, username] };
        }
        return { ...m, reactions: nextReactions };
      })
    );

    // Thread messages update as well
    setThreadMessages((prev) =>
      prev.map((m) => {
        if (m._id !== messageId) return m;
        const nextReactions = { ...(m.reactions || {}) };
        if (hasReacted) {
          const filtered = (nextReactions[emoji]?.usernames || []).filter(
            (u) => u !== username
          );
          if (filtered.length === 0) {
            delete nextReactions[emoji];
          } else {
            nextReactions[emoji] = { usernames: filtered };
          }
        } else {
          const currentList = nextReactions[emoji]?.usernames || [];
          nextReactions[emoji] = { usernames: [...currentList, username] };
        }
        return { ...m, reactions: nextReactions };
      })
    );

    try {
      await rcClient.setReaction(emoji, messageId, !hasReacted);
    } catch (err) {
      console.error('Failed to update reaction', err);
    }
  };

  // ── Pin / Unpin ───────────────────────────────────────────────────────
  const handleTogglePin = async (msg: RCMessage) => {
    const isPinned = !!msg.pinned;
    setMessages((prev) =>
      prev.map((m) => (m._id === msg._id ? { ...m, pinned: !isPinned } : m))
    );
    try {
      if (isPinned) {
        await rcClient.unpinMessage(msg._id);
      } else {
        await rcClient.pinMessage(msg._id);
      }
    } catch (err) {
      console.error('Failed to toggle pin', err);
    }
  };

  // ── Edit Message ──────────────────────────────────────────────────────
  const handleSaveEdit = async (msgId: string) => {
    if (!editingMessageText.trim()) return;
    const newText = editingMessageText.trim();
    setEditingMessageId(null);

    setMessages((prev) =>
      prev.map((m) =>
        m._id === msgId ? { ...m, msg: newText, editedAt: new Date().toISOString() } : m
      )
    );

    try {
      await rcClient.updateMessage(activeRoomId, msgId, newText);
    } catch (err) {
      console.error('Failed to edit message', err);
    }
  };

  // ── Delete Message ────────────────────────────────────────────────────
  const handleDeleteMessage = async (msgId: string) => {
    if (!confirm('Are you sure you want to delete this message?')) return;
    setMessages((prev) => prev.filter((m) => m._id !== msgId));
    setThreadMessages((prev) => prev.filter((m) => m._id !== msgId));

    try {
      await rcClient.deleteMessage(activeRoomId, msgId);
    } catch (err) {
      console.error('Failed to delete message', err);
    }
  };

  // ── Create Channel ────────────────────────────────────────────────────
  const handleCreateChannelSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newChannelName.trim()) return;
    const sanitizedName = newChannelName
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9_-]/g, '-');

    try {
      let created: RCRoom;
      if (newChannelIsPrivate) {
        created = await rcClient.createPrivateGroup(
          sanitizedName,
          newChannelMembers,
          false,
          undefined,
          { topic: newChannelTopic }
        );
      } else {
        created = await rcClient.createChannel(
          sanitizedName,
          newChannelMembers,
          false,
          newChannelTopic
        );
        if (newChannelTopic && created) {
          created.topic = newChannelTopic;
        }
      }
      setRooms((prev) => [...prev, created]);
      setActiveRoomId(created._id);
      setCreateChannelModalOpen(false);
      setNewChannelName('');
      setNewChannelMembers([]);
      setNewChannelTopic('');
      setNewChannelIsPrivate(false);
    } catch (err) {
      console.error('Failed to create channel', err);
    }
  };

  // ── Create or Open Direct Message ─────────────────────────────────────
  const handleOpenDmWithUser = async (targetUser: RCUser) => {
    setNewDmModalOpen(false);
    setQuickSwitcherOpen(false);
    try {
      const dmRoom = await rcClient.createDirectMessage(targetUser.username);
      setRooms((prev) => {
        if (prev.some((r) => r._id === dmRoom._id)) return prev;
        return [...prev, dmRoom];
      });
      setActiveRoomId(dmRoom._id);
    } catch (err) {
      console.error('Failed to open DM', err);
    }
  };

  // ── Filtered Messages by In-Channel Search ────────────────────────────
  const displayedMessages = useMemo(() => {
    if (!inChannelSearchQuery.trim()) return messages;
    const q = inChannelSearchQuery.toLowerCase();
    return messages.filter(
      (m) =>
        m.msg.toLowerCase().includes(q) ||
        m.u.name.toLowerCase().includes(q) ||
        m.u.username.toLowerCase().includes(q)
    );
  }, [messages, inChannelSearchQuery]);

  // ── Quick Switcher Filtered Items ─────────────────────────────────────
  const quickSwitcherResults = useMemo(() => {
    if (!quickSwitcherQuery.trim()) {
      return rooms.map((r) => ({ type: 'room' as const, data: r }));
    }
    const q = quickSwitcherQuery.toLowerCase();
    const matchedRooms = rooms
      .filter(
        (r) =>
          r.name.toLowerCase().includes(q) ||
          (r.fname && r.fname.toLowerCase().includes(q))
      )
      .map((r) => ({ type: 'room' as const, data: r }));

    const matchedUsers = allUsers
      .filter(
        (u) =>
          u.username.toLowerCase().includes(q) ||
          u.name.toLowerCase().includes(q)
      )
      .map((u) => ({ type: 'user' as const, data: u }));

    return [...matchedRooms, ...matchedUsers];
  }, [rooms, allUsers, quickSwitcherQuery]);

  const handleQuickSwitcherSelect = (index: number) => {
    const item = quickSwitcherResults[index];
    if (!item) return;
    if (item.type === 'room') {
      selectRoom(item.data._id);
      setQuickSwitcherOpen(false);
    } else {
      void handleOpenDmWithUser(item.data);
    }
  };

  // Formatting helpers for rich markdown
  const insertFormatting = (prefix: string, suffix = prefix) => {
    if (!composerInputRef.current) return;
    const start = composerInputRef.current.selectionStart;
    const end = composerInputRef.current.selectionEnd;
    const selected = composerText.substring(start, end);
    const replacement = `${prefix}${selected || 'text'}${suffix}`;
    const next =
      composerText.substring(0, start) +
      replacement +
      composerText.substring(end);
    setComposerText(next);
    setTimeout(() => {
      composerInputRef.current?.focus();
      composerInputRef.current?.setSelectionRange(
        start + prefix.length,
        start + prefix.length + (selected.length || 4)
      );
    }, 10);
  };

  // ───────────────────────────────────────────────────────────────────────
  // RENDER HELPERS
  // ───────────────────────────────────────────────────────────────────────
  const getStatusColor = (status: RCUserStatus) => {
    switch (status) {
      case 'online':
        return 'bg-emerald-500';
      case 'away':
        return 'bg-amber-400';
      case 'busy':
        return 'bg-rose-500';
      case 'offline':
      default:
        return 'bg-slate-300';
    }
  };

  const renderMarkdown = (text: string) => {
    // Basic Markdown parser: bold, italic, inline code, links, blockquotes, mentions
    const lines = text.split('\n');

    return (
      <div className="space-y-1 leading-relaxed text-sm text-slate-800 break-words select-text">
        {lines.map((line, lIdx) => {
          if (line.startsWith('> ')) {
            return (
              <blockquote
                key={lIdx}
                className="pl-3 border-l-3 border-indigo-400 text-slate-600 bg-indigo-50/40 py-1 rounded-r text-sm my-1 italic"
              >
                {line.slice(2)}
              </blockquote>
            );
          }

          // Replace mentions @username with badge
          const mentionParts = line.split(/(@[a-zA-Z0-9_.-]+)/g);

          return (
            <p key={lIdx} className="min-h-[1.25rem]">
              {mentionParts.map((part, pIdx) => {
                if (part.startsWith('@')) {
                  return (
                    <span
                      key={pIdx}
                      className="inline-flex items-center font-semibold text-indigo-700 bg-indigo-50 px-1.5 py-0.2 rounded border border-indigo-200/60 mx-0.5 text-xs font-mono"
                    >
                      {part}
                    </span>
                  );
                }

                // Inline code: `code`
                const codeParts = part.split(/(`[^`]+`)/g);
                return codeParts.map((cPart, cIdx) => {
                  if (cPart.startsWith('`') && cPart.endsWith('`')) {
                    return (
                      <code
                        key={cIdx}
                        className="px-1.5 py-0.5 rounded bg-slate-100 font-mono text-xs text-indigo-700 border border-slate-200"
                      >
                        {cPart.slice(1, -1)}
                      </code>
                    );
                  }

                  // Bold: **text**
                  const boldParts = cPart.split(/(\*\*[^*]+\*\*)/g);
                  return boldParts.map((bPart, bIdx) => {
                    if (bPart.startsWith('**') && bPart.endsWith('**')) {
                      return (
                        <strong key={bIdx} className="font-bold text-slate-900">
                          {bPart.slice(2, -2)}
                        </strong>
                      );
                    }
                    return <span key={bIdx}>{bPart}</span>;
                  });
                });
              })}
            </p>
          );
        })}
      </div>
    );
  };

  const renderAttachmentCard = (att: RCAttachment, keyIdx: number) => {
    const isImage =
      att.file_type?.startsWith('image/') ||
      att.image_url ||
      att.title.match(/\.(png|jpe?g|gif|webp|svg)$/i);
    const isPdf = att.title.endsWith('.pdf') || att.file_type === 'application/pdf';
    const isSheet =
      att.title.match(/\.(xlsx|xls|csv)$/i) ||
      att.file_type?.includes('spreadsheet') ||
      att.file_type?.includes('csv');

    if (isImage) {
      const url =
        att.image_url ||
        'https://images.unsplash.com/photo-1551288049-bebda4e38f71?w=800&auto=format&fit=crop&q=80';
      return (
        <div key={keyIdx} className="mt-2.5 max-w-sm rounded-xl overflow-hidden border border-slate-200 bg-white shadow-2xs group relative">
          <img
            src={url}
            alt={att.title}
            className="w-full max-h-60 object-cover cursor-pointer hover:opacity-95 transition-opacity"
            onClick={() => setLightboxImageUrl(url)}
          />
          <div className="p-2.5 flex items-center justify-between bg-slate-50 border-t border-slate-100">
            <span className="text-xs font-semibold text-slate-800 truncate">
              {att.title}
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setLightboxImageUrl(url)}
                className="p-1 rounded text-slate-500 hover:text-slate-800 hover:bg-slate-200 transition-colors"
                title="Expand image"
              >
                <Eye className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
      );
    }

    return (
      <div
        key={keyIdx}
        className="mt-2 flex items-center justify-between p-3 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 transition-colors max-w-md shadow-2xs"
      >
        <div className="flex items-center gap-3 min-w-0">
          <div
            className={`w-10 h-10 rounded-lg flex items-center justify-center shrink-0 ${
              isPdf
                ? 'bg-rose-50 text-rose-600 border border-rose-200'
                : isSheet
                ? 'bg-emerald-50 text-emerald-600 border border-emerald-200'
                : 'bg-indigo-50 text-indigo-600 border border-indigo-200'
            }`}
          >
            {isPdf ? (
              <FileText className="w-5 h-5" />
            ) : isSheet ? (
              <FileSpreadsheet className="w-5 h-5" />
            ) : (
              <FileText className="w-5 h-5" />
            )}
          </div>
          <div className="min-w-0">
            <p className="text-xs font-bold text-slate-900 truncate">
              {att.title}
            </p>
            <p className="text-[11px] text-slate-500 font-mono">
              {att.file_size ? `${Math.round(att.file_size / 1024)} KB` : 'Document'} ·{' '}
              {isPdf ? 'Adobe PDF' : isSheet ? 'Spreadsheet' : 'Data File'}
            </p>
          </div>
        </div>
        <a
          href={att.title_link || '#'}
          download={att.title}
          target="_blank"
          rel="noopener noreferrer"
          className="p-2 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-200 transition-colors shrink-0"
          title="Download attachment"
        >
          <Download className="w-4 h-4" />
        </a>
      </div>
    );
  };

  // ───────────────────────────────────────────────────────────────────────
  // COMPONENT RENDER
  // ───────────────────────────────────────────────────────────────────────
  return (
    <div className="relative flex w-full h-[calc(100vh-4.25rem)] bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-xs select-none">
      {/* ─────────────────────────────────────────────────────────────────
          PANE 1: LEFT NAVIGATION SIDEBAR (260px)
         ───────────────────────────────────────────────────────────────── */}
      <aside className="w-64 shrink-0 bg-slate-50/90 border-r border-slate-200 flex flex-col justify-between">
        <div className="flex flex-col min-h-0 flex-1">
          {/* User Profile & Presence Header */}
          <div className="p-3 border-b border-slate-200/80 bg-white/60">
            <div className="relative">
              <button
                type="button"
                onClick={() => setStatusDropdownOpen((prev) => !prev)}
                className="w-full flex items-center justify-between p-2 rounded-xl hover:bg-slate-100 transition-colors text-left"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="relative shrink-0">
                    <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-indigo-600 to-blue-600 text-white font-bold text-xs flex items-center justify-center shadow-2xs">
                      {user.fullName.slice(0, 1).toUpperCase()}
                    </div>
                    <span
                      className={`absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full ring-2 ring-white ${getStatusColor(
                        userStatus
                      )}`}
                    />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-bold text-slate-900 truncate">
                      {user.fullName}
                    </p>
                    <p className="text-[11px] text-slate-500 capitalize flex items-center gap-1">
                      <span>{userStatus}</span>
                      <ChevronDown className="w-3 h-3 text-slate-400" />
                    </p>
                  </div>
                </div>
              </button>

              {/* Status Dropdown */}
              {statusDropdownOpen && (
                <div className="absolute top-full left-0 mt-1 w-48 bg-white border border-slate-200 rounded-xl shadow-lg p-1.5 z-40 space-y-0.5">
                  {(['online', 'away', 'busy', 'offline'] as RCUserStatus[]).map(
                    (st) => (
                      <button
                        key={st}
                        type="button"
                        onClick={() => void handleSetStatus(st)}
                        className={`w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-xs font-medium text-slate-700 hover:bg-slate-100 transition-colors ${
                          userStatus === st ? 'bg-indigo-50 text-indigo-700' : ''
                        }`}
                      >
                        <span
                          className={`w-2 h-2 rounded-full ${getStatusColor(st)}`}
                        />
                        <span className="capitalize">{st}</span>
                        {userStatus === st && (
                          <Check className="w-3.5 h-3.5 ml-auto text-indigo-600" />
                        )}
                      </button>
                    )
                  )}
                </div>
              )}
            </div>

            {/* Quick-Jump Trigger (Cmd+K) */}
            <button
              type="button"
              onClick={() => {
                setQuickSwitcherOpen(true);
                setQuickSwitcherQuery('');
              }}
              className="mt-2.5 w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg bg-white border border-slate-200 text-slate-500 hover:text-slate-800 hover:border-slate-300 transition-all text-xs"
            >
              <div className="flex items-center gap-2">
                <Search className="w-3.5 h-3.5 text-slate-400" />
                <span>Jump to...</span>
              </div>
              <kbd className="px-1.5 py-0.5 rounded bg-slate-100 text-[10px] font-mono font-semibold text-slate-500 border border-slate-200">
                ⌘K
              </kbd>
            </button>
          </div>

          {/* Navigation Channel & DM Lists */}
          <div className="flex-1 overflow-y-auto p-2 space-y-4 scrollbar-thin">
            {/* Starred Section */}
            {rooms.some((r) => r.isStarred) && (
              <div>
                <button
                  type="button"
                  onClick={() => setStarredOpen((prev) => !prev)}
                  className="w-full flex items-center justify-between px-2 py-1 text-xs font-bold text-slate-500 uppercase tracking-wider hover:text-slate-800"
                >
                  <span className="flex items-center gap-1.5">
                    {starredOpen ? (
                      <ChevronDown className="w-3.5 h-3.5" />
                    ) : (
                      <ChevronRight className="w-3.5 h-3.5" />
                    )}
                    Starred
                  </span>
                </button>
                {starredOpen && (
                  <div className="mt-1 space-y-0.5">
                    {rooms
                      .filter((r) => r.isStarred)
                      .map((room) => {
                        const isActive = room._id === activeRoomId;
                        return (
                          <button
                            key={room._id}
                            type="button"
                            onClick={() => selectRoom(room._id)}
                            className={`w-full flex items-center justify-between px-2 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                              isActive
                                ? 'bg-indigo-600 text-white font-semibold shadow-2xs'
                                : 'text-slate-700 hover:bg-slate-200/60'
                            }`}
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              <Star
                                className={`w-3.5 h-3.5 shrink-0 ${
                                  isActive
                                    ? 'text-yellow-300 fill-yellow-300'
                                    : 'text-amber-500 fill-amber-500'
                                }`}
                              />
                              <span className="truncate">
                                {room.t === 'd'
                                  ? room.fname || room.name
                                  : `# ${room.name}`}
                              </span>
                            </div>
                          </button>
                        );
                      })}
                  </div>
                )}
              </div>
            )}

            {/* Channels Section */}
            <div>
              <div className="flex items-center justify-between px-2 py-1 text-xs font-bold text-slate-500 uppercase tracking-wider">
                <button
                  type="button"
                  onClick={() => setChannelsOpen((prev) => !prev)}
                  className="flex items-center gap-1.5 hover:text-slate-800"
                >
                  {channelsOpen ? (
                    <ChevronDown className="w-3.5 h-3.5" />
                  ) : (
                    <ChevronRight className="w-3.5 h-3.5" />
                  )}
                  Channels
                </button>
                <button
                  type="button"
                  onClick={() => setCreateChannelModalOpen(true)}
                  className="p-1 rounded hover:bg-slate-200 text-slate-500 hover:text-slate-900 transition-colors"
                  title="Create channel"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </div>

              {channelsOpen && (
                <div className="mt-1 space-y-0.5">
                  {rooms
                    .filter((r) => r.t !== 'd')
                    .map((room) => {
                      const isActive = room._id === activeRoomId;
                      const isPrivate = room.t === 'p';
                      return (
                        <button
                          key={room._id}
                          type="button"
                          onClick={() => selectRoom(room._id)}
                          className={`w-full group flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                            isActive
                              ? 'bg-indigo-600 text-white font-semibold shadow-2xs'
                              : 'text-slate-700 hover:bg-slate-200/60'
                          }`}
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            {isPrivate ? (
                              <Lock
                                className={`w-3.5 h-3.5 shrink-0 ${
                                  isActive ? 'text-indigo-200' : 'text-slate-400'
                                }`}
                              />
                            ) : (
                              <Hash
                                className={`w-3.5 h-3.5 shrink-0 ${
                                  isActive ? 'text-indigo-200' : 'text-slate-400'
                                }`}
                              />
                            )}
                            <span className="truncate">{room.name}</span>
                          </div>

                          <div className="flex items-center gap-1.5 shrink-0">
                            {room.unread ? (
                              <span
                                className={`px-1.5 py-0.2 rounded-full text-[10px] font-bold ${
                                  isActive
                                    ? 'bg-white text-indigo-700'
                                    : 'bg-indigo-600 text-white'
                                }`}
                              >
                                {room.unread}
                              </span>
                            ) : null}
                            <button
                              type="button"
                              onClick={(e) => void toggleStar(room._id, e)}
                              className={`opacity-0 group-hover:opacity-100 transition-opacity p-0.5 ${
                                room.isStarred ? 'opacity-100' : ''
                              }`}
                            >
                              <Star
                                className={`w-3 h-3 ${
                                  room.isStarred
                                    ? 'text-amber-400 fill-amber-400'
                                    : isActive
                                    ? 'text-white/60 hover:text-white'
                                    : 'text-slate-400 hover:text-amber-500'
                                }`}
                              />
                            </button>
                          </div>
                        </button>
                      );
                    })}
                </div>
              )}
            </div>

            {/* Direct Messages Section */}
            <div>
              <div className="flex items-center justify-between px-2 py-1 text-xs font-bold text-slate-500 uppercase tracking-wider">
                <button
                  type="button"
                  onClick={() => setDmsOpen((prev) => !prev)}
                  className="flex items-center gap-1.5 hover:text-slate-800"
                >
                  {dmsOpen ? (
                    <ChevronDown className="w-3.5 h-3.5" />
                  ) : (
                    <ChevronRight className="w-3.5 h-3.5" />
                  )}
                  Direct Messages
                </button>
                <button
                  type="button"
                  onClick={() => setNewDmModalOpen(true)}
                  className="p-1 rounded hover:bg-slate-200 text-slate-500 hover:text-slate-900 transition-colors"
                  title="New direct message"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </div>

              {dmsOpen && (
                <div className="mt-1 space-y-0.5">
                  {rooms
                    .filter((r) => r.t === 'd')
                    .map((room) => {
                      const isActive = room._id === activeRoomId;
                      const dmStatus = room.dmStatus || 'offline';
                      return (
                        <button
                          key={room._id}
                          type="button"
                          onClick={() => selectRoom(room._id)}
                          className={`w-full group flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                            isActive
                              ? 'bg-indigo-600 text-white font-semibold shadow-2xs'
                              : 'text-slate-700 hover:bg-slate-200/60'
                          }`}
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <span
                              className={`w-2 h-2 rounded-full shrink-0 ${
                                isActive ? 'bg-white' : getStatusColor(dmStatus)
                              }`}
                            />
                            <span className="truncate">
                              {room.fname || room.name}
                            </span>
                          </div>

                          <div className="flex items-center gap-1.5 shrink-0">
                            {room.unread ? (
                              <span
                                className={`px-1.5 py-0.2 rounded-full text-[10px] font-bold ${
                                  isActive
                                    ? 'bg-white text-indigo-700'
                                    : 'bg-indigo-600 text-white'
                                }`}
                              >
                                {room.unread}
                              </span>
                            ) : null}
                            <button
                              type="button"
                              onClick={(e) => void toggleStar(room._id, e)}
                              className={`opacity-0 group-hover:opacity-100 transition-opacity p-0.5 ${
                                room.isStarred ? 'opacity-100' : ''
                              }`}
                            >
                              <Star
                                className={`w-3 h-3 ${
                                  room.isStarred
                                    ? 'text-amber-400 fill-amber-400'
                                    : isActive
                                    ? 'text-white/60 hover:text-white'
                                    : 'text-slate-400 hover:text-amber-500'
                                }`}
                              />
                            </button>
                          </div>
                        </button>
                      );
                    })}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Live Status Indicator Footer */}
        <div className="p-3 border-t border-slate-200/80 bg-white/70 flex items-center justify-between text-[11px] text-slate-500 font-mono">
          <div className="flex items-center gap-1.5">
            <span className={`w-2 h-2 rounded-full ${connected ? 'bg-emerald-500' : 'bg-amber-500'}`} />
            <span className="font-semibold text-slate-700">{connected ? 'Team Chat Connected' : 'Chat Disconnected'}</span>
          </div>
          <span className="font-semibold text-slate-400">{connected ? 'Syncing every 2s' : 'Retrying'}</span>
        </div>
      </aside>

      {chatError && <div role="alert" className="absolute top-2 left-2 right-2 z-50 rounded-lg border border-red-200 bg-white p-3 text-sm text-red-700">{chatError}<button className="ml-3 underline" onClick={() => setChatError('')}>Dismiss</button></div>}
      {/* ─────────────────────────────────────────────────────────────────
          PANE 2: CENTER MAIN CHANNEL STREAM
         ───────────────────────────────────────────────────────────────── */}
      <section className="flex-1 flex flex-col min-w-0 bg-white">
        {/* Channel Stream Header */}
        <div className="h-14 px-4 border-b border-slate-200/80 flex items-center justify-between bg-white shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            {activeRoom?.t === 'p' ? (
              <Lock className="w-5 h-5 text-slate-500 shrink-0" />
            ) : activeRoom?.t === 'd' ? (
              <div className="relative shrink-0">
                <span className="w-6 h-6 rounded-md bg-indigo-100 text-indigo-700 font-bold text-xs flex items-center justify-center">
                  {(activeRoom.fname || activeRoom.name).slice(0, 1)}
                </span>
                <span
                  className={`absolute -bottom-0.5 -right-0.5 w-2 h-2 rounded-full ${getStatusColor(
                    activeRoom.dmStatus || 'offline'
                  )}`}
                />
              </div>
            ) : (
              <Hash className="w-5 h-5 text-slate-500 shrink-0" />
            )}

            <div className="min-w-0 flex items-center gap-2">
              <h2 className="font-bold text-sm text-slate-900 truncate">
                {activeRoom?.t === 'd'
                  ? activeRoom.fname || activeRoom.name
                  : activeRoom?.name}
              </h2>

              {activeRoom && (
                <button
                  type="button"
                  onClick={() => void toggleStar(activeRoom._id)}
                  className="p-1 rounded hover:bg-slate-100 text-slate-400 hover:text-amber-500 transition-colors"
                  title={activeRoom.isStarred ? 'Unstar channel' : 'Star channel'}
                >
                  <Star
                    className={`w-4 h-4 ${
                      activeRoom.isStarred
                        ? 'text-amber-400 fill-amber-400'
                        : 'text-slate-300'
                    }`}
                  />
                </button>
              )}

              {activeRoom?.topic && (
                <span className="hidden md:inline-block text-xs text-slate-500 border-l border-slate-200 pl-2 truncate max-w-sm">
                  {activeRoom.topic}
                </span>
              )}
            </div>
          </div>

          {/* Header Action Tools */}
          <div className="flex items-center gap-2 shrink-0">
            {/* In-Channel Search */}
            {showInChannelSearch ? (
              <div className="relative flex items-center">
                <input
                  type="text"
                  value={inChannelSearchQuery}
                  onChange={(e) => setInChannelSearchQuery(e.target.value)}
                  placeholder={`Search in #${activeRoom?.name}...`}
                  autoFocus
                  className="w-48 sm:w-64 px-2.5 py-1 text-xs border border-indigo-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                />
                <button
                  type="button"
                  onClick={() => {
                    setShowInChannelSearch(false);
                    setInChannelSearchQuery('');
                  }}
                  className="absolute right-2 text-slate-400 hover:text-slate-600"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setShowInChannelSearch(true)}
                className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition-colors"
                title="Search this channel"
              >
                <Search className="w-4 h-4" />
              </button>
            )}

            {/* Pinned Messages Drawer Toggle */}
            <button
              type="button"
              onClick={() => {
                setRightDrawerMode((prev) =>
                  prev === 'details' ? null : 'details'
                );
              }}
              className={`p-1.5 rounded-lg transition-colors flex items-center gap-1 text-xs ${
                rightDrawerMode === 'details'
                  ? 'bg-indigo-50 text-indigo-700 font-semibold'
                  : 'text-slate-500 hover:text-slate-900 hover:bg-slate-100'
              }`}
              title="Pinned messages & Room details"
            >
              <Pin className="w-4 h-4" />
              <span className="hidden sm:inline">Details</span>
            </button>
          </div>
        </div>

        {/* Message Stream Feed */}
        <div onScroll={event => { const el = event.currentTarget; followMessages.current = el.scrollHeight - el.scrollTop - el.clientHeight < 100; if (followMessages.current) setNewMessageCount(0); }} className="flex-1 overflow-y-auto p-4 space-y-4 scrollbar-thin bg-slate-50/30">
          {loadingMessages ? (
            <div className="h-full flex items-center justify-center text-slate-400 text-xs">
              <span className="animate-spin mr-2">◷</span> Loading conversation...
            </div>
          ) : displayedMessages.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center p-6">
              <div className="w-12 h-12 rounded-2xl bg-indigo-50 text-indigo-600 flex items-center justify-center mb-3">
                <MessageSquare className="w-6 h-6" />
              </div>
              <h3 className="font-bold text-sm text-slate-800">
                This is the start of #{activeRoom?.name}
              </h3>
              <p className="text-xs text-slate-500 max-w-sm mt-1">
                {activeRoom?.topic ||
                  'Send a message, share files, or collaborate with the team.'}
              </p>
            </div>
          ) : (
            displayedMessages.map((msg, index) => {
              const day = parseTimestamp(msg.ts)?.toLocaleDateString([], {weekday:'long',month:'long',day:'numeric',year:'numeric'}) || 'Date unavailable';
              const previousDay = index > 0 ? parseTimestamp(displayedMessages[index-1].ts)?.toLocaleDateString([], {weekday:'long',month:'long',day:'numeric',year:'numeric'}) : null;
              const isCurrentUser = msg.u.username === user.email;
              const isEditing = editingMessageId === msg._id;
              const hasReplies = (msg.tcount || 0) > 0;

              return (
                <React.Fragment key={msg._id}>
                {day !== previousDay && <div className="flex items-center gap-3 py-2 text-xs font-semibold text-slate-500"><div className="h-px flex-1 bg-slate-200"/><span>{day}</span><div className="h-px flex-1 bg-slate-200"/></div>}
                <div
                  className={`group relative flex gap-3 p-2 -mx-2 rounded-xl transition-colors hover:bg-slate-100/70 ${
                    msg.pinned ? 'bg-amber-50/50 border-l-2 border-amber-400' : ''
                  }`}
                >
                  {/* Avatar */}
                  <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-indigo-500 to-purple-600 text-white font-extrabold text-xs flex items-center justify-center shrink-0 shadow-2xs mt-0.5">
                    {msg.u.name.slice(0, 1).toUpperCase()}
                  </div>

                  {/* Message Body */}
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-xs text-slate-900">
                        {msg.u.name}
                      </span>
                      <span className="text-[11px] text-slate-500 font-mono">
                        {formatNotificationTime(msg.ts)}
                      </span>
                      {msg.pinned && (
                        <span className="flex items-center gap-1 text-[10px] font-semibold text-amber-600 bg-amber-50 px-1.5 py-0.2 rounded border border-amber-200">
                          <Pin className="w-2.5 h-2.5" /> Pinned
                        </span>
                      )}
                      {msg.editedAt && (
                        <span className="text-[10px] text-slate-500 italic">
                          (edited)
                        </span>
                      )}
                    </div>

                    {/* Content or Edit Box */}
                    {isEditing ? (
                      <div className="mt-2 space-y-2">
                        <textarea
                          value={editingMessageText}
                          onChange={(e) => setEditingMessageText(e.target.value)}
                          className="w-full p-2.5 text-xs rounded-lg border border-indigo-300 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 bg-white"
                          rows={3}
                          autoFocus
                        />
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => void handleSaveEdit(msg._id)}
                            className="px-2.5 py-1 rounded bg-indigo-600 text-white font-semibold text-xs hover:bg-indigo-700 transition-colors"
                          >
                            Save
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingMessageId(null)}
                            className="px-2.5 py-1 rounded text-slate-600 hover:bg-slate-200 font-semibold text-xs transition-colors"
                          >
                            Cancel
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="mt-1">{renderMarkdown(msg.msg)}</div>
                    )}

                    {/* Attachments */}
                    {msg.attachments &&
                      msg.attachments.length > 0 &&
                      msg.attachments.map((att, aIdx) =>
                        renderAttachmentCard(att, aIdx)
                      )}

                    {/* Reactions Bar */}
                    {msg.reactions && Object.keys(msg.reactions).length > 0 && (
                      <div className="mt-2 flex flex-wrap gap-1.5 items-center">
                        {Object.entries(msg.reactions).map(([emoji, item]) => {
                          const currentUsername = user.email;
                          const hasReacted = item.usernames.includes(currentUsername);
                          return (
                            <button
                              key={emoji}
                              type="button"
                              onClick={() => void handleToggleReaction(msg._id, emoji)}
                              className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-xs font-medium border transition-colors ${
                                hasReacted
                                  ? 'bg-indigo-50 border-indigo-300 text-indigo-700 shadow-2xs font-semibold'
                                  : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-100'
                              }`}
                              title={item.usernames.join(', ')}
                            >
                              <span>{emoji}</span>
                              <span className="text-[11px] font-mono">
                                {item.usernames.length}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    )}

                    {/* Thread Reply Bar */}
                    {hasReplies && (
                      <div className="mt-2">
                        <button
                          type="button"
                          onClick={() => void openThread(msg)}
                          className="inline-flex items-center gap-2 text-xs font-semibold text-indigo-600 hover:text-indigo-800 bg-indigo-50/60 hover:bg-indigo-100/80 px-2.5 py-1 rounded-lg border border-indigo-200/50 transition-colors"
                        >
                          <CornerDownRight className="w-3.5 h-3.5" />
                          <span>
                            {msg.tcount} {msg.tcount === 1 ? 'reply' : 'replies'}
                          </span>
                          <span className="text-[11px] text-slate-500 font-mono font-normal">
                            Last reply{' '}
                            {msg.tlm
                              ? formatNotificationTime(msg.tlm)
                              : ''}
                          </span>
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Hover Floating Action Bar */}
                  <div className="absolute right-3 top-2 opacity-0 group-hover:opacity-100 transition-opacity bg-white border border-slate-200 shadow-md rounded-lg p-0.5 flex items-center gap-0.5 z-10">
                    <button
                      type="button"
                      onClick={() => void handleToggleReaction(msg._id, '👍')}
                      className="p-1 hover:bg-slate-100 rounded text-slate-600 text-xs"
                      title="React 👍"
                    >
                      👍
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleToggleReaction(msg._id, '❤️')}
                      className="p-1 hover:bg-slate-100 rounded text-slate-600 text-xs"
                      title="React ❤️"
                    >
                      ❤️
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleToggleReaction(msg._id, '🎉')}
                      className="p-1 hover:bg-slate-100 rounded text-slate-600 text-xs"
                      title="React 🎉"
                    >
                      🎉
                    </button>

                    <div className="w-[1px] h-3 bg-slate-200 mx-0.5" />

                    <button
                      type="button"
                      onClick={() => void openThread(msg)}
                      className="p-1 hover:bg-slate-100 rounded text-slate-500 hover:text-slate-900"
                      title="Reply in thread"
                    >
                      <CornerDownRight className="w-3.5 h-3.5" />
                    </button>

                    <button
                      type="button"
                      onClick={() => void handleTogglePin(msg)}
                      className="p-1 hover:bg-slate-100 rounded text-slate-500 hover:text-slate-900"
                      title={msg.pinned ? 'Unpin message' : 'Pin message'}
                    >
                      <Pin
                        className={`w-3.5 h-3.5 ${
                          msg.pinned ? 'text-amber-500 fill-amber-500' : ''
                        }`}
                      />
                    </button>

                    {isCurrentUser && (
                      <button
                        type="button"
                        onClick={() => {
                          setEditingMessageId(msg._id);
                          setEditingMessageText(msg.msg);
                        }}
                        className="p-1 hover:bg-slate-100 rounded text-slate-500 hover:text-slate-900"
                        title="Edit message"
                      >
                        <Edit2 className="w-3.5 h-3.5" />
                      </button>
                    )}

                    {(isCurrentUser || user.role === 'admin') && (
                      <button
                        type="button"
                        onClick={() => void handleDeleteMessage(msg._id)}
                        className="p-1 hover:bg-rose-50 rounded text-slate-500 hover:text-rose-600"
                        title="Delete message"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
                </React.Fragment>
              );
            })
          )}
          <div ref={messagesEndRef} />
        </div>

        {newMessageCount > 0 && <button className="mx-auto my-2 rounded-full bg-indigo-600 px-4 py-2 text-xs font-semibold text-white" onClick={() => { followMessages.current = true; setNewMessageCount(0); messagesEndRef.current?.scrollIntoView({behavior:'smooth'}); }}>{newMessageCount} new {newMessageCount === 1 ? 'message' : 'messages'} · Jump to latest ↓</button>}
        {/* Live Typing Banner */}
        {typingUsers.size > 0 && (
          <div className="px-4 py-1 text-xs text-slate-500 flex items-center gap-1.5 italic bg-slate-50/50 border-t border-slate-100">
            <span className="flex gap-1">
              <span className="w-1.5 h-1.5 rounded-full bg-indigo-500 animate-bounce" />
              <span className="w-1.5 h-1.5 rounded-full bg-indigo-500 animate-bounce [animation-delay:0.2s]" />
              <span className="w-1.5 h-1.5 rounded-full bg-indigo-500 animate-bounce [animation-delay:0.4s]" />
            </span>
            <span>
              {Array.from(typingUsers).join(', ')}{' '}
              {typingUsers.size === 1 ? 'is typing...' : 'are typing...'}
            </span>
          </div>
        )}

        {/* ── Enterprise Message Composer ──────────────────────────────── */}
        <div className="p-4 border-t border-slate-200 bg-white">
          <div className="relative border border-slate-200 rounded-xl focus-within:border-indigo-400 focus-within:ring-2 focus-within:ring-indigo-500/10 transition-all bg-white shadow-2xs">
            {/* Formatting Toolbar */}
            <div className="flex items-center gap-1 p-1.5 border-b border-slate-100 text-slate-500">
              <button
                type="button"
                onClick={() => insertFormatting('**')}
                className="p-1 rounded hover:bg-slate-100 hover:text-slate-900 transition-colors"
                title="Bold"
              >
                <Bold className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => insertFormatting('*')}
                className="p-1 rounded hover:bg-slate-100 hover:text-slate-900 transition-colors"
                title="Italic"
              >
                <Italic className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => insertFormatting('`')}
                className="p-1 rounded hover:bg-slate-100 hover:text-slate-900 transition-colors"
                title="Inline Code"
              >
                <Code className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => insertFormatting('> ')}
                className="p-1 rounded hover:bg-slate-100 hover:text-slate-900 transition-colors"
                title="Quote"
              >
                <Quote className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => insertFormatting('- ')}
                className="p-1 rounded hover:bg-slate-100 hover:text-slate-900 transition-colors"
                title="Bullet List"
              >
                <List className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* Mention Suggestions Popover */}
            {mentionSuggestions.length > 0 && (
              <div className="absolute bottom-full left-2 mb-1 w-60 bg-white border border-slate-200 rounded-xl shadow-lg p-1.5 z-40 space-y-0.5">
                <p className="px-2 py-1 text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                  Mention Team Member
                </p>
                {mentionSuggestions.map((mUser, idx) => (
                  <button
                    key={mUser._id}
                    type="button"
                    onClick={() => insertMention(mUser)}
                    className={`w-full flex items-center gap-2 px-2 py-1.5 rounded-lg text-xs font-medium text-left transition-colors ${
                      idx === mentionIndex
                        ? 'bg-indigo-50 text-indigo-700'
                        : 'text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    <span
                      className={`w-2 h-2 rounded-full ${getStatusColor(
                        mUser.status
                      )}`}
                    />
                    <span className="font-semibold">{mUser.name}</span>
                    <span className="text-[11px] text-slate-400 font-mono">
                      @{mUser.username}
                    </span>
                  </button>
                ))}
              </div>
            )}

            {/* Attached File Preview Badges */}
            {composerAttachments.length > 0 && (
              <div className="p-2 flex flex-wrap gap-2 border-b border-slate-100 bg-slate-50/50">
                {composerAttachments.map((file, fIdx) => (
                  <div
                    key={fIdx}
                    className="flex items-center gap-1.5 px-2 py-1 bg-white border border-slate-200 rounded-lg text-xs text-slate-700 shadow-2xs"
                  >
                    <FileText className="w-3.5 h-3.5 text-indigo-500" />
                    <span className="truncate max-w-[150px]">{file.name}</span>
                    <button
                      type="button"
                      onClick={() =>
                        setComposerAttachments((prev) =>
                          prev.filter((_, idx) => idx !== fIdx)
                        )
                      }
                      className="text-slate-400 hover:text-slate-600"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </div>
                ))}
              </div>
            )}

            {/* Textarea */}
            <textarea
              ref={composerInputRef}
              value={composerText}
              onChange={handleComposerChange}
              onKeyDown={handleComposerKeyDown}
              placeholder={`Message #${activeRoom?.name || 'channel'}...`}
              rows={2}
              className="w-full p-3 text-xs sm:text-sm text-slate-800 placeholder-slate-400 focus:outline-none resize-none bg-transparent"
            />

            {/* Bottom Actions Row */}
            <div className="flex items-center justify-between p-2 pt-0">
              <div className="flex items-center gap-1 text-slate-500">
                <input
                  ref={fileInputRef}
                  type="file"
                  multiple
                  className="hidden"
                  onChange={(e) => {
                    if (e.target.files) {
                      setComposerAttachments((prev) => [
                        ...prev,
                        ...Array.from(e.target.files || []),
                      ]);
                    }
                  }}
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="p-1.5 rounded-lg hover:bg-slate-100 hover:text-slate-900 transition-colors"
                  title="Attach files (PDF, sheets, images)"
                >
                  <Paperclip className="w-4 h-4" />
                </button>

                {/* Emoji Picker Toggle */}
                <div className="relative">
                  <button
                    type="button"
                    onClick={() => setComposerEmojiPickerOpen((prev) => !prev)}
                    className="p-1.5 rounded-lg hover:bg-slate-100 hover:text-slate-900 transition-colors"
                    title="Insert emoji"
                  >
                    <Smile className="w-4 h-4" />
                  </button>

                  {composerEmojiPickerOpen && (
                    <div className="absolute bottom-full left-0 mb-2 w-64 bg-white border border-slate-200 rounded-xl shadow-lg p-2 z-40 grid grid-cols-6 gap-1">
                      {COMMON_EMOJIS.map((emoji) => (
                        <button
                          key={emoji}
                          type="button"
                          onClick={() => {
                            setComposerText((prev) => prev + emoji);
                            setComposerEmojiPickerOpen(false);
                            composerInputRef.current?.focus();
                          }}
                          className="p-1.5 hover:bg-slate-100 rounded text-base flex items-center justify-center transition-colors"
                        >
                          {emoji}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {/* Send Button */}
              <button
                type="button"
                onClick={() => void handleSendMessage()}
                disabled={
                  isSending || !activeRoomId || (!composerText.trim() && composerAttachments.length === 0)
                }
                className="px-3 py-1.5 rounded-lg bg-indigo-600 text-white font-semibold text-xs flex items-center gap-1.5 hover:bg-indigo-700 disabled:opacity-40 disabled:cursor-not-allowed transition-all shadow-2xs"
              >
                <span>{isSending ? 'Sending…' : 'Send'}</span>
                <Send className="w-3 h-3" />
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* ─────────────────────────────────────────────────────────────────
          PANE 3: RIGHT CONTEXTUAL DRAWER (360px, COLLAPSIBLE)
         ───────────────────────────────────────────────────────────────── */}
      {rightDrawerMode && (
        <aside className="w-80 shrink-0 border-l border-slate-200 bg-white flex flex-col justify-between">
          {/* Header */}
          <div className="h-14 px-4 border-b border-slate-200 flex items-center justify-between shrink-0 bg-white">
            <h3 className="font-bold text-sm text-slate-900">
              {rightDrawerMode === 'thread'
                ? 'Thread'
                : 'Room Details & Pins'}
            </h3>
            <button
              type="button"
              onClick={() => {
                setRightDrawerMode(null);
                setActiveThreadParent(null);
              }}
              className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Drawer Body */}
          {rightDrawerMode === 'thread' && activeThreadParent ? (
            <div className="flex-1 flex flex-col min-h-0">
              {/* Parent Message Pinned at Top */}
              <div className="p-3 border-b border-slate-100 bg-slate-50/50">
                <div className="flex items-center gap-2">
                  <div className="w-7 h-7 rounded-lg bg-indigo-600 text-white font-bold text-xs flex items-center justify-center">
                    {activeThreadParent.u.name.slice(0, 1)}
                  </div>
                  <span className="font-bold text-xs text-slate-900">
                    {activeThreadParent.u.name}
                  </span>
                  <span className="text-[10px] text-slate-500 font-mono">
                    {formatNotificationTime(activeThreadParent.ts)}
                  </span>
                </div>
                <div className="mt-2 text-xs text-slate-800">
                  {renderMarkdown(activeThreadParent.msg)}
                </div>
              </div>

              {/* Replies Feed */}
              <div className="flex-1 overflow-y-auto p-3 space-y-3 scrollbar-thin">
                <div className="flex items-center gap-2 my-1">
                  <div className="h-[1px] flex-1 bg-slate-200" />
                  <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                    {threadMessages.length}{' '}
                    {threadMessages.length === 1 ? 'Reply' : 'Replies'}
                  </span>
                  <div className="h-[1px] flex-1 bg-slate-200" />
                </div>

                {threadMessages.map((reply) => (
                  <div key={reply._id} className="flex gap-2.5 text-xs">
                    <div className="w-6 h-6 rounded-md bg-indigo-100 text-indigo-700 font-bold text-[11px] flex items-center justify-center shrink-0 mt-0.5">
                      {reply.u.name.slice(0, 1)}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="font-semibold text-slate-900">
                          {reply.u.name}
                        </span>
                        <span className="text-[10px] text-slate-400 font-mono">
                          {formatNotificationTime(reply.ts)}
                        </span>
                      </div>
                      <div className="mt-0.5">{renderMarkdown(reply.msg)}</div>
                    </div>
                  </div>
                ))}
                <div ref={threadMessagesEndRef} />
              </div>

              {/* Thread Composer */}
              <div className="p-3 border-t border-slate-200 bg-white">
                <div className="border border-slate-200 rounded-xl p-2 bg-white focus-within:border-indigo-400 focus-within:ring-2 focus-within:ring-indigo-500/10">
                  <textarea
                    value={threadComposerText}
                    onChange={(e) => setThreadComposerText(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && !e.shiftKey) {
                        e.preventDefault();
                        void handleSendThreadReply();
                      }
                    }}
                    placeholder="Reply to thread..."
                    rows={2}
                    className="w-full text-xs text-slate-800 placeholder-slate-400 focus:outline-none resize-none"
                  />
                  <div className="flex justify-end mt-1">
                    <button
                      type="button"
                      onClick={() => void handleSendThreadReply()}
                      disabled={!threadComposerText.trim()}
                      className="px-2.5 py-1 rounded bg-indigo-600 text-white font-semibold text-xs disabled:opacity-40"
                    >
                      Reply
                    </button>
                  </div>
                </div>
              </div>
            </div>
          ) : (
            /* Details & Pinned Mode */
            <div className="flex-1 overflow-y-auto p-4 space-y-5 scrollbar-thin">
              {/* Channel Meta */}
              <div>
                <h4 className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-2">
                  About #{activeRoom?.name}
                </h4>
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs space-y-2">
                  <div>
                    <span className="text-slate-500">Topic:</span>{' '}
                    <span className="font-medium text-slate-800">
                      {activeRoom?.topic || 'No topic set.'}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-500">Type:</span>{' '}
                    <span className="font-medium text-slate-800 capitalize">
                      {activeRoom?.t === 'p'
                        ? 'Private Group'
                        : activeRoom?.t === 'd'
                        ? 'Direct Message'
                        : 'Public Channel'}
                    </span>
                  </div>
                </div>
              </div>

              {/* Pinned Messages */}
              <div>
                <h4 className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-2 flex items-center gap-1.5">
                  <Pin className="w-3.5 h-3.5 text-amber-500" />
                  Pinned Messages (
                  {messages.filter((m) => m.pinned).length})
                </h4>

                <div className="space-y-2">
                  {messages.filter((m) => m.pinned).length === 0 ? (
                    <p className="text-xs text-slate-400 italic">
                      No pinned messages in this room.
                    </p>
                  ) : (
                    messages
                      .filter((m) => m.pinned)
                      .map((pMsg) => (
                        <div
                          key={pMsg._id}
                          className="p-2.5 rounded-xl border border-amber-200 bg-amber-50/40 text-xs relative group"
                        >
                          <div className="flex items-center justify-between mb-1">
                            <span className="font-semibold text-slate-900">
                              {pMsg.u.name}
                            </span>
                            <button
                              type="button"
                              onClick={() => void handleTogglePin(pMsg)}
                              className="text-amber-700 hover:text-amber-900 text-[10px] font-bold"
                            >
                              Unpin
                            </button>
                          </div>
                          <p className="text-slate-700 line-clamp-2">
                            {pMsg.msg}
                          </p>
                        </div>
                      ))
                  )}
                </div>
              </div>

              {/* Room Members */}
              <div>
                <h4 className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-2 flex items-center gap-1.5">
                  <Users className="w-3.5 h-3.5" />
                  Members Directory ({allUsers.length})
                </h4>
                <div className="space-y-1.5">
                  {allUsers.map((u) => (
                    <div
                      key={u._id}
                      className="flex items-center justify-between p-2 rounded-lg hover:bg-slate-50 border border-transparent hover:border-slate-200 transition-colors"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className={`w-2 h-2 rounded-full ${getStatusColor(
                            u.status
                          )}`}
                        />
                        <span className="text-xs font-semibold text-slate-800 truncate">
                          {u.name}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => void handleOpenDmWithUser(u)}
                        className="text-[11px] font-medium text-indigo-600 hover:text-indigo-800"
                      >
                        Message
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </aside>
      )}

      {/* ─────────────────────────────────────────────────────────────────
          MODAL: QUICK SWITCHER (Cmd+K)
         ───────────────────────────────────────────────────────────────── */}
      {quickSwitcherOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-start justify-center pt-20 p-4"
          onClick={() => setQuickSwitcherOpen(false)}
        >
          <div
            className="w-full max-w-lg bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden animate-in fade-in zoom-in-95 duration-150"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="p-3 border-b border-slate-200 flex items-center gap-2.5">
              <Search className="w-4 h-4 text-slate-400" />
              <input
                type="text"
                value={quickSwitcherQuery}
                onChange={(e) => {
                  setQuickSwitcherQuery(e.target.value);
                  setQuickSwitcherIndex(0);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'ArrowDown') {
                    e.preventDefault();
                    setQuickSwitcherIndex((prev) =>
                      (prev + 1) % quickSwitcherResults.length
                    );
                  } else if (e.key === 'ArrowUp') {
                    e.preventDefault();
                    setQuickSwitcherIndex((prev) =>
                      prev === 0 ? quickSwitcherResults.length - 1 : prev - 1
                    );
                  } else if (e.key === 'Enter') {
                    e.preventDefault();
                    handleQuickSwitcherSelect(quickSwitcherIndex);
                  }
                }}
                placeholder="Search channels, direct messages, or members..."
                autoFocus
                className="w-full text-sm text-slate-800 placeholder-slate-400 focus:outline-none"
              />
              <kbd className="px-1.5 py-0.5 rounded bg-slate-100 text-[10px] font-mono text-slate-500 border border-slate-200">
                ESC
              </kbd>
            </div>

            <div className="max-h-80 overflow-y-auto p-2 space-y-1 scrollbar-thin">
              {quickSwitcherResults.length === 0 ? (
                <p className="p-4 text-center text-xs text-slate-400">
                  No matching rooms or users found.
                </p>
              ) : (
                quickSwitcherResults.map((item, idx) => {
                  const isSelected = idx === quickSwitcherIndex;
                  if (item.type === 'room') {
                    const r = item.data;
                    return (
                      <button
                        key={r._id}
                        type="button"
                        onClick={() => handleQuickSwitcherSelect(idx)}
                        className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-medium transition-colors text-left ${
                          isSelected
                            ? 'bg-indigo-600 text-white font-semibold'
                            : 'text-slate-700 hover:bg-slate-100'
                        }`}
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          {r.t === 'd' ? (
                            <span
                              className={`w-2 h-2 rounded-full ${getStatusColor(
                                r.dmStatus || 'offline'
                              )}`}
                            />
                          ) : (
                            <Hash className="w-3.5 h-3.5 opacity-70" />
                          )}
                          <span className="truncate">
                            {r.t === 'd' ? r.fname || r.name : `# ${r.name}`}
                          </span>
                        </div>
                        <span className="text-[10px] opacity-70">
                          {r.t === 'd' ? 'Direct Message' : 'Channel'}
                        </span>
                      </button>
                    );
                  } else {
                    const u = item.data;
                    return (
                      <button
                        key={u._id}
                        type="button"
                        onClick={() => handleQuickSwitcherSelect(idx)}
                        className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-medium transition-colors text-left ${
                          isSelected
                            ? 'bg-indigo-600 text-white font-semibold'
                            : 'text-slate-700 hover:bg-slate-100'
                        }`}
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <span
                            className={`w-2 h-2 rounded-full ${getStatusColor(
                              u.status
                            )}`}
                          />
                          <span className="truncate">{u.name}</span>
                          <span className="text-[10px] opacity-70 font-mono">
                            @{u.username}
                          </span>
                        </div>
                        <span className="text-[10px] opacity-70">Member</span>
                      </button>
                    );
                  }
                })
              )}
            </div>
          </div>
        </div>
      )}

      {/* ─────────────────────────────────────────────────────────────────
          MODAL: CREATE CHANNEL
         ───────────────────────────────────────────────────────────────── */}
      {createChannelModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setCreateChannelModalOpen(false)}
        >
          <div
            className="w-full max-w-md bg-white rounded-2xl shadow-2xl border border-slate-200 p-6 animate-in fade-in zoom-in-95 duration-150"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-bold text-base text-slate-900">
                Create a Channel
              </h3>
              <button
                type="button"
                onClick={() => setCreateChannelModalOpen(false)}
                className="text-slate-400 hover:text-slate-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreateChannelSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Channel Name
                </label>
                <div className="relative">
                  <span className="absolute left-3 top-2.5 text-slate-400 text-sm font-bold">
                    #
                  </span>
                  <input
                    type="text"
                    value={newChannelName}
                    onChange={(e) => setNewChannelName(e.target.value)}
                    placeholder="e.g. project-aura"
                    required
                    className="w-full pl-7 pr-3 py-2 text-sm border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Topic / Purpose (optional)
                </label>
                <input
                  type="text"
                  value={newChannelTopic}
                  onChange={(e) => setNewChannelTopic(e.target.value)}
                  placeholder="What is this channel about?"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                />
              </div>

              <div className="flex items-center justify-between p-3 rounded-xl bg-slate-50 border border-slate-200">
                <div>
                  <p className="text-xs font-bold text-slate-900">
                    Make Private
                  </p>
                  <p className="text-[11px] text-slate-500">
                    When private, a channel can only be viewed or joined by invitation.
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={newChannelIsPrivate}
                  onChange={(e) => setNewChannelIsPrivate(e.target.checked)}
                  className="w-4 h-4 text-indigo-600 rounded border-slate-300 focus:ring-indigo-500"
                />
              </div>

              {newChannelIsPrivate && <fieldset className="max-h-40 overflow-y-auto space-y-2"><legend className="text-xs font-bold text-slate-700">Invite company members</legend>{allUsers.filter(member => member._id !== user.id).map(member => <label key={member._id} className="flex items-center gap-2 text-sm"><input type="checkbox" checked={newChannelMembers.includes(member._id)} onChange={event => setNewChannelMembers(current => event.target.checked ? [...current, member._id] : current.filter(id => id !== member._id))} />{member.name}</label>)}</fieldset>}
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setCreateChannelModalOpen(false)}
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-700 hover:bg-slate-100 transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={!newChannelName.trim()}
                  className="px-4 py-2 rounded-xl text-xs font-semibold bg-indigo-600 text-white hover:bg-indigo-700 disabled:opacity-40 transition-colors shadow-2xs"
                >
                  Create Channel
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ─────────────────────────────────────────────────────────────────
          MODAL: NEW DIRECT MESSAGE
         ───────────────────────────────────────────────────────────────── */}
      {newDmModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setNewDmModalOpen(false)}
        >
          <div
            className="w-full max-w-md bg-white rounded-2xl shadow-2xl border border-slate-200 p-6 animate-in fade-in zoom-in-95 duration-150"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-bold text-base text-slate-900">
                Direct Messages
              </h3>
              <button
                type="button"
                onClick={() => setNewDmModalOpen(false)}
                className="text-slate-400 hover:text-slate-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="mb-3">
              <input
                type="text"
                value={dmSearchQuery}
                onChange={(e) => setDmSearchQuery(e.target.value)}
                placeholder="Find or start a conversation by name..."
                autoFocus
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
              />
            </div>

            <div className="max-h-64 overflow-y-auto space-y-1 scrollbar-thin">
              {allUsers
                .filter(
                  (u) =>
                    u.name.toLowerCase().includes(dmSearchQuery.toLowerCase()) ||
                    u.username.toLowerCase().includes(dmSearchQuery.toLowerCase())
                )
                .map((targetUser) => (
                  <button
                    key={targetUser._id}
                    type="button"
                    onClick={() => void handleOpenDmWithUser(targetUser)}
                    className="w-full flex items-center justify-between p-2.5 rounded-xl hover:bg-slate-100 transition-colors text-left"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="relative shrink-0">
                        <div className="w-8 h-8 rounded-lg bg-indigo-100 text-indigo-700 font-bold text-xs flex items-center justify-center">
                          {targetUser.name.slice(0, 1)}
                        </div>
                        <span
                          className={`absolute -bottom-0.5 -right-0.5 w-2 h-2 rounded-full ring-2 ring-white ${getStatusColor(
                            targetUser.status
                          )}`}
                        />
                      </div>
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-slate-900 truncate">
                          {targetUser.name}
                        </p>
                        <p className="text-[11px] text-slate-500 font-mono">
                          @{targetUser.username}
                        </p>
                      </div>
                    </div>
                    <span className="text-xs font-semibold text-indigo-600">
                      Message
                    </span>
                  </button>
                ))}
            </div>
          </div>
        </div>
      )}

      {/* ─────────────────────────────────────────────────────────────────
          MODAL: LIGHTBOX IMAGE PREVIEW
         ───────────────────────────────────────────────────────────────── */}
      {lightboxImageUrl && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/80 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setLightboxImageUrl(null)}
        >
          <div
            className="relative max-w-4xl max-h-[90vh] bg-white rounded-2xl overflow-hidden shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setLightboxImageUrl(null)}
              className="absolute top-3 right-3 p-1.5 rounded-full bg-slate-900/60 text-white hover:bg-slate-900 transition-colors z-10"
            >
              <X className="w-5 h-5" />
            </button>
            <img
              src={lightboxImageUrl}
              alt="Enlarged preview"
              className="w-full h-full object-contain max-h-[85vh]"
            />
          </div>
        </div>
      )}
    </div>
  );
};
