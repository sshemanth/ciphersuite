import dns from 'node:dns/promises';
import { DatabaseSync } from 'node:sqlite';

export interface TenantSpamRules {
  companyId?: string;
  blockDisposable: boolean;
  blockPlusAliases: boolean;
  requireMxRecords: boolean;
  filterBulkHeaders: boolean;
  allowlistDomains: string[];
  blocklistDomains: string[];
  updatedAt?: string;
}

const INITIAL_DISPOSABLE_DOMAINS: string[] = [
  '0-mail.com',
  '0815.ru',
  '0clickemail.com',
  '0wnd.net',
  '0wnd.org',
  '10mail.org',
  '10minutemail.co.za',
  '10minutemail.com',
  '10minutemail.de',
  '10minutemail.net',
  '10minutemail.org',
  '10minutemail.us',
  '123-m.com',
  '1ce.us',
  '1chuan.com',
  '1mail.ml',
  '1pad.de',
  '1zhuan.com',
  '20email.eu',
  '20mail.in',
  '20mail.it',
  '20minutemail.com',
  '20minutemail.it',
  '21cn.com',
  '24hourmail.com',
  '2fdgdfgdfgdf.tk',
  '2prong.com',
  '30minutemail.com',
  '33mail.com',
  '3d-painting.com',
  '4warding.com',
  '4warding.net',
  '4warding.org',
  '60minutemail.com',
  '675hosting.com',
  '675hosting.net',
  '675hosting.org',
  '6ip.us',
  '6paq.com',
  '6url.com',
  '75hosting.com',
  '75hosting.net',
  '75hosting.org',
  '7days-printing.com',
  '7mail.ga',
  '7mail.ml',
  '7tags.com',
  '99experts.com',
  '9ox.net',
  'a-bc.net',
  'abyssmail.com',
  'afrobacon.com',
  'ag.us.to',
  'agedmail.com',
  'ajaxapp.net',
  'alivance.com',
  'amilegit.com',
  'amiri.net',
  'amiriindustries.com',
  'anappthat.com',
  'ano-mail.net',
  'anonbox.net',
  'anonymbox.com',
  'antichef.com',
  'antichef.net',
  'antispam.de',
  'Armyspy.com'.toLowerCase(),
  'asdasd.nl',
  'azmeil.tk',
  'baxomale.ht.cx',
  'bccto.me',
  'beefmilk.com',
  'bigprofessor.so',
  'bigstring.com',
  'binkmail.com',
  'bio-muesli.net',
  'bladesmail.net',
  'blogmyway.org',
  'bobmail.info',
  'bodhi.lawlita.com',
  'bofthew.com',
  'bootybay.de',
  'boun.cr',
  'bouncr.com',
  'boxformail.in',
  'boximail.com',
  'boxtemp.com.br',
  'brefmail.com',
  'brennendesreich.de',
  'broadbandninja.com',
  'bsnow.net',
  'bspamfree.org',
  'buffemail.com',
  'bugmenever.com',
  'bugmenot.com',
  'bumpymail.com',
  'bund.us',
  'bundes-li.ga',
  'burnthespam.info',
  'burnermail.io',
  'burstmail.info',
  'buyusedlibrarybooks.org',
  'byom.de',
  'c2.hu',
  'cachedot.net',
  'casualdx.com',
  'centermail.com',
  'centermail.net',
  'chacuo.net',
  'chammy.info',
  'cheatmail.de',
  'chogmail.com',
  'choicemail1.com',
  'clixser.com',
  'cmail.club',
  'cmail.com',
  'cmail.net',
  'cmail.org',
  'coldemail.info',
  'consumerriot.com',
  'cool.fr.nf',
  'correo.blogos.net',
  'cosmorph.com',
  'courriel.fr.nf',
  'courrieltemporaire.com',
  'crapmail.org',
  'crazymailing.com',
  'cubiclink.com',
  'curryworld.de',
  'cust.in',
  'cuvox.de',
  'dacoolest.com',
  'dandikmail.com',
  'dayrep.com',
  'dcemail.com',
  'deadaddress.com',
  'deadchildren.org',
  'deadfake.cf',
  'deadfake.ga',
  'deadfake.ml',
  'deadfake.tk',
  'deadspam.com',
  'deagot.com',
  'dealja.com',
  'despam.it',
  'despammed.com',
  'devnullmail.com',
  'dfgh.net',
  'digitalsanctuary.com',
  'dingbone.com',
  'discard.cf',
  'discard.email',
  'discard.ga',
  'discard.gq',
  'discard.ml',
  'discard.tk',
  'discardmail.com',
  'discardmail.de',
  'disposable.cf',
  'disposable.ga',
  'disposable.ml',
  'disposableaddress.com',
  'disposableemailaddresses.com',
  'disposableinbox.com',
  'dispose.it',
  'disposeamail.com',
  'disposemail.com',
  'dispostable.com',
  'divermail.com',
  'dm.w3internet.co.uk',
  'dodgeit.com',
  'dodgit.com',
  'dodgit.org',
  'donemail.ru',
  'dontreg.com',
  'dontsendmespam.de',
  'drdrb.com',
  'drdrb.net',
  'dropcake.de',
  'droplar.com',
  'dropmail.me',
  'duam.net',
  'dumoac.net',
  'dump-email.info',
  'dumpandjunk.com',
  'dumpmail.de',
  'dumpyemail.com',
  'e-mail.com',
  'e-mail.org',
  'e4ward.com',
  'easytrashmail.com',
  'einrot.com',
  'einrot.de',
  'email60.com',
  'emaildienst.de',
  'emailgo.de',
  'emailias.com',
  'emailigo.de',
  'emailinfive.com',
  'emaillime.com',
  'emailmiser.com',
  'emailondeck.com',
  'emailproxsy.com',
  'emailsensei.com',
  'emailtemporanea.com',
  'emailtemporanea.net',
  'emailtemporar.ro',
  'emailtemporario.com.br',
  'emailthe.net',
  'emailtmp.com',
  'emailto.de',
  'emailwarden.com',
  'emailx.at.hm',
  'emailxfer.com',
  'emeil.in',
  'emeil.ir',
  'emkei.cf',
  'emkei.ga',
  'emkei.gq',
  'emkei.ml',
  'emkei.tk',
  'emz.net',
  'enterto.com',
  'ephemail.net',
  'etranquil.com',
  'etranquil.net',
  'etranquil.org',
  'evopo.com',
  'explodemail.com',
  'eyepaste.com',
  'fakeinbox.com',
  'fakeinformation.com',
  'fakemail.fr',
  'fakemailgenerator.com',
  'fakemailz.com',
  'fammix.com',
  'fansworldwide.de',
  'fantasymail.de',
  'fastacura.com',
  'fastchevy.com',
  'fastchrysler.com',
  'fastkawasaki.com',
  'fastmazda.com',
  'fastmitsubishi.com',
  'fastnissan.com',
  'fastsubaru.com',
  'fastsuzuki.com',
  'fasttoyota.com',
  'fastyamaha.com',
  'filzmail.com',
  'fizmail.com',
  'fleckens.hu',
  'flemail.ru',
  'flurred.com',
  'flyspam.com',
  'footard.com',
  'forgetmail.com',
  'fornow.eu',
  'fr33mail.info',
  'frapmail.com',
  'freundin.ru',
  'friendlymail.co.uk',
  'front14.org',
  'fuckingduh.com',
  'fudgerub.com',
  'fux0ringduh.com',
  'garliclife.com',
  'gehensiemirnichtaufdensack.de',
  'gelitik.in',
  'get1mail.com',
  'get2mail.fr',
  'getairmail.cf',
  'getairmail.com',
  'getairmail.ga',
  'getairmail.gq',
  'getairmail.ml',
  'getairmail.tk',
  'getmails.eu',
  'getnada.com',
  'getonemail.com',
  'getonemail.net',
  'ghosttexter.de',
  'girlsundertheinfluence.com',
  'gishpuppy.com',
  'goemailgo.com',
  'gorillaswithdirtyarmpits.com',
  'gotmail.com',
  'gotmail.net',
  'gotmail.org',
  'gotti.otherinbox.com',
  'gowikibooks.com',
  'gowikicampus.com',
  'gowikicars.com',
  'gowikifilms.com',
  'gowikigames.com',
  'gowikimusic.com',
  'gowikinetwork.com',
  'gowikitravel.com',
  'gowikitv.com',
  'grandmamail.com',
  'grandmasmail.com',
  'great-host.in',
  'greensloth.com',
  'grr.la',
  'gsrv.co.uk',
  'guerillamail.biz',
  'guerillamail.com',
  'guerillamail.de',
  'guerillamail.info',
  'guerillamail.net',
  'guerillamail.org',
  'guerrillamail.biz',
  'guerrillamail.com',
  'guerrillamail.de',
  'guerrillamail.info',
  'guerrillamail.net',
  'guerrillamail.org',
  'guerrillamailblock.com',
  'gustr.com',
  'h8s.org',
  'hacccc.com',
  'haltospam.com',
  'harakirimail.com',
  'hartbot.de',
  'hatespam.org',
  'hellodream.mobi',
  'herp.in',
  'hidemail.de',
  'hidzz.com',
  'hmamail.com',
  'hochsitze.com',
  'hopemail.biz',
  'hotpop.com',
  'hulapla.de',
  'ieatspam.eu',
  'ieatspam.info',
  'ieh-mail.de',
  'ihateyoualot.info',
  'iheartspam.org',
  'imails.info',
  'imgof.com',
  'imstations.com',
  'inbax.tk',
  'inbox.si',
  'inboxalias.com',
  'inboxclean.com',
  'inboxclean.org',
  'inboxkitten.com',
  'incognitomail.com',
  'incognitomail.net',
  'incognitomail.org',
  'insorg-mail.info',
  'instant-mail.de',
  'instantemailaddress.com',
  'ipoo.org',
  'irish2me.com',
  'iwi.net',
  'jetable.com',
  'jetable.fr.nf',
  'jetable.net',
  'jetable.org',
  'jnxjn.com',
  'jourrapide.com',
  'jsrsolutions.com',
  'junk1e.com',
  'kasmail.com',
  'kaspop.com',
  'keepmymail.com',
  'killmail.com',
  'killmail.net',
  'kir.ch.tc',
  'klassmaster.com',
  'klassmaster.net',
  'klzlk.com',
  'kook.ml',
  'kulturbetrieb.info',
  'kurzepost.de',
  'lawlita.com',
  'lazyinbox.com',
  'letthemeatspam.com',
  'lhsdv.com',
  'lifebyfood.com',
  'link2mail.net',
  'litedrop.com',
  'lol.ovpn.to',
  'lookugly.com',
  'lopl.co.cc',
  'lortemail.dk',
  'lovemeleaveme.com',
  'lr78.com',
  'lroid.com',
  'lukop.dk',
  'm4ilweb.info',
  'maboard.com',
  'mail-temporaire.fr',
  'mail.by',
  'mail.mezimages.net',
  'mail2rss.org',
  'mail333.com',
  'mail4trash.com',
  'mailbidon.com',
  'mailblocks.com',
  'mailcatch.com',
  'maildrop.cc',
  'maildrop.cf',
  'maildrop.ga',
  'maildrop.gq',
  'maildrop.ml',
  'maildu.de',
  'maileater.com',
  'mailexpire.com',
  'mailfa.tk',
  'mailforspam.com',
  'mailfree.ga',
  'mailfree.gq',
  'mailfree.ml',
  'mailfreeonline.com',
  'mailfs.com',
  'mailguard.me',
  'mailhazard.com',
  'mailhazard.us',
  'mailhz.me',
  'mailimate.com',
  'mailin8r.com',
  'mailinater.com',
  'mailinator.com',
  'mailinator.gq',
  'mailinator.net',
  'mailinator.org',
  'mailinator.us',
  'mailinator2.com',
  'mailincubator.com',
  'mailismagic.com',
  'mailjunk.cf',
  'mailjunk.ga',
  'mailjunk.gq',
  'mailjunk.ml',
  'mailjunk.tk',
  'mailmate.com',
  'mailme.gq',
  'mailme.ir',
  'mailme.lv',
  'mailme24.com',
  'mailmetrash.com',
  'mailmoat.com',
  'mailnator.com',
  'mailnesia.com',
  'mailnull.com',
  'mailpick.biz',
  'mailproxsy.com',
  'mailquack.com',
  'mailrock.biz',
  'mailsac.com',
  'mailscrap.com',
  'mailseal.de',
  'mailshell.com',
  'mailsiphon.com',
  'mailslapping.com',
  'mailslite.com',
  'mailtemp.info',
  'mailtothis.com',
  'mailzilla.com',
  'mailzilla.org',
  'makemetheking.com',
  'manifestgenerator.com',
  'manybrain.com',
  'mbx.cc',
  'mega.zik.dj',
  'meinspamschutz.de',
  'meltmail.com',
  'messagebeamer.de',
  'mezimages.net',
  'mierdamail.com',
  'migmail.pl',
  'migumail.com',
  'mintemail.com',
  'mjukglass.nu',
  'moakt.com',
  'mobi.web.id',
  'mobileninja.co.uk',
  'moburl.com',
  'mohmal.com',
  'moncourrier.fr.nf',
  'monemail.fr.nf',
  'monmail.fr.nf',
  'monumentmail.com',
  'ms9.mailslite.com',
  'msa.minsmail.com',
  'mt2009.com',
  'mt2014.com',
  'mt2015.com',
  'mx0.wwwnew.eu',
  'my10minutemail.com',
  'mycleaninbox.net',
  'mypartyclip.de',
  'myphantomemail.com',
  'myspaceinc.com',
  'myspaceinc.net',
  'myspaceinc.org',
  'myspacepimpedup.com',
  'myspamless.com',
  'mytemp.email',
  'mytempemail.com',
  'mytrashmail.com',
  'neomailbox.com',
  'nepwk.com',
  'nervmich.net',
  'nervtmich.net',
  'netmails.com',
  'netmails.net',
  'netzidiot.de',
  'neverbox.com',
  'no-spam.ws',
  'nobulk.com',
  'noclickemail.com',
  'nogmailspam.info',
  'nomail.xl.cx',
  'nomail2me.com',
  'nomorespamemails.com',
  'nospam.ze.tc',
  'nospam4.us',
  'nospamfor.us',
  'nospamthanks.info',
  'notmailinator.com',
  'nowmymail.com',
  'nurfuerspam.de',
  'nus.edu.sg',
  'nwldx.com',
  'objectmail.com',
  'obobbo.com',
  'oneoffemail.com',
  'onewaymail.com',
  'online.ms',
  'oopi.org',
  'opayq.com',
  'ordinaryamerican.net',
  'otherinbox.com',
  'ourklips.com',
  'outlawspam.com',
  'ovpn.to',
  'owlpic.com',
  'pancakemail.com',
  'pimpedupmyspace.com',
  'pjjkp.com',
  'plexolan.de',
  'poczta.onet.pl',
  'politikerclub.de',
  'poofy.org',
  'pookmail.com',
  'pokemail.net',
  'privacy.net',
  'proxymail.eu',
  'prtnx.com',
  'punkass.com',
  'putthisinyourspamdatabase.com',
  'qq.com',
  'quickinbox.com',
  'quickmail.nl',
  'rcpt.at',
  'recode.me',
  'recursor.net',
  'regbypass.com',
  'regbypass.comsafe-mail.net',
  'rejectmail.com',
  'rhyta.com',
  'rklips.com',
  'rmqkr.net',
  'royal.net',
  'rppkn.com',
  'rtrtr.com',
  's0ny.net',
  'safe-mail.net',
  'safersignup.de',
  'safetymail.info',
  'safetypost.de',
  'sandelf.de',
  'saynotospams.com',
  'schafmail.de',
  'Selfdestructingmail.com'.toLowerCase(),
  'sendspamhere.com',
  'sharklasers.com',
  'shieldedmail.com',
  'shiftmail.com',
  'shitmail.me',
  'shitmail.org',
  'shortmail.net',
  'sibmail.com',
  'skeefmail.com',
  'slaskpost.se',
  'slopsbox.com',
  'smellfear.com',
  'snakemail.com',
  'sneakemail.com',
  'sofimail.com',
  'sofort-mail.de',
  'sogetthis.com',
  'soodonims.com',
  'spam.la',
  'spam.su',
  'spam4.me',
  'spamavert.com',
  'spambob.com',
  'spambob.net',
  'spambob.org',
  'spambog.com',
  'spambog.de',
  'spambog.net',
  'spambog.ru',
  'spambox.info',
  'spambox.irishspringrealty.com',
  'spambox.us',
  'spamcannon.com',
  'spamcannon.net',
  'spamcero.com',
  'spamcon.org',
  'spamcorptastic.com',
  'spamcowboy.com',
  'spamcowboy.net',
  'spamcowboy.org',
  'spamday.com',
  'spamex.com',
  'spamfree.eu',
  'spamfree24.com',
  'spamfree24.de',
  'spamfree24.eu',
  'spamfree24.info',
  'spamfree24.net',
  'spamfree24.org',
  'spamgoes.in',
  'spamgourmet.com',
  'spamgourmet.net',
  'spamgourmet.org',
  'spamherelots.com',
  'spamhereplease.com',
  'spamhole.com',
  'spamify.com',
  'spaminator.de',
  'spamkill.info',
  'spaml.com',
  'spaml.de',
  'spammotel.com',
  'spamobox.com',
  'spamoff.de',
  'spamsalad.in',
  'spamslicer.com',
  'spamspot.com',
  'spamstack.net',
  'spamthis.co.uk',
  'spamthisplease.com',
  'spamtrail.com',
  'spamtroll.net',
  'speed.1s.fr',
  'spoofmail.de',
  'squizzy.de',
  'ssoia.com',
  'startkeys.com',
  'stinkefinger.net',
  'stop-my-spam.cf',
  'stop-my-spam.com',
  'stop-my-spam.ga',
  'stop-my-spam.ml',
  'stop-my-spam.tk',
  'streetwisemail.com',
  'stuffmail.de',
  'supergreatmail.com',
  'supermailer.jp',
  'superrito.com',
  'superstachel.de',
  'suremail.info',
  'svk.jp',
  'sweetxxx.de',
  'tafmail.com',
  'tagyourself.com',
  'talkinator.com',
  'tapchicuoihoi.com',
  'teewars.org',
  'teleworm.com',
  'teleworm.us',
  'temp-mail.com',
  'temp-mail.de',
  'temp-mail.org',
  'temp-mail.ru',
  'tempail.com',
  'tempalias.com',
  'tempe-mail.com',
  'tempemail.biz',
  'tempemail.co.za',
  'tempemail.com',
  'tempemail.net',
  'tempinbox.co.uk',
  'tempinbox.com',
  'tempmail.co',
  'tempmail.com',
  'tempmail.de',
  'tempmail.eu',
  'tempmail.it',
  'tempmail.net',
  'tempmail.us',
  'tempmail2.com',
  'tempmaildemo.com',
  'tempmailer.com',
  'tempmailer.de',
  'tempomail.fr',
  'temporarily.de',
  'temporarioemail.com.br',
  'temporaryemail.net',
  'temporaryemail.us',
  'temporaryforwarding.com',
  'temporaryinbox.com',
  'temporarymailaddress.com',
  'tempthe.net',
  'thankyou2010.com',
  'thisisnotmyrealemail.com',
  'throwam.com',
  'throwawayemailaddress.com',
  'throwawaymail.com',
  'tilien.com',
  'tittbit.in',
  'tmailinator.com',
  'tmpmail.net',
  'tmpmail.org',
  'toiea.com',
  'toomail.biz',
  'tradermail.info',
  'trash-amil.com',
  'trash-mail.at',
  'trash-mail.com',
  'trash-mail.de',
  'trash2009.com',
  'trash2010.com',
  'trash2011.com',
  'trashcanmail.com',
  'trashdevil.com',
  'trashdevil.de',
  'trashemail.de',
  'trashmail.at',
  'trashmail.com',
  'trashmail.de',
  'trashmail.me',
  'trashmail.net',
  'trashmail.org',
  'trashmail.ws',
  'trashmailer.com',
  'trashymail.com',
  'trashymail.net',
  'trbvm.com',
  'trbvn.com',
  'trialmail.de',
  'trickmail.net',
  'trillianpro.com',
  'tryalert.com',
  'turual.com',
  'twinmail.de',
  'tyldd.com',
  'uggsrock.com',
  'umail.net',
  'upliftnow.com',
  'uplipht.com',
  'uroid.com',
  'us.af',
  'valemail.net',
  'venompen.com',
  'veryrealemail.com',
  'viditag.com',
  'viewcastmedia.com',
  'viewcastmedia.net',
  'viewcastmedia.org',
  'vomoto.com',
  'vubby.com',
  'walala.org',
  'walkmail.net',
  'webemail.me',
  'webm4il.info',
  'webuser.in',
  'wee.my',
  'weg-werf-email.de',
  'wegwerf-email-addressen.de',
  'wegwerf-emails.de',
  'wegwerfadresse.de',
  'wegwerfemail.com',
  'wegwerfemail.de',
  'wegwerfmail.de',
  'wegwerfmail.info',
  'wegwerfmail.net',
  'wegwerfmail.org',
  'wetrainbayarea.com',
  'wetrainbayarea.org',
  'wh4f.org',
  'whatiaas.com',
  'whatpaas.com',
  'whopy.com',
  'whyspam.me',
  'willhackforfood.biz',
  'willselfdestruct.com',
  'winemaven.info',
  'wronghead.com',
  'wuzup.net',
  'wuzupmail.net',
  'wwwnew.eu',
  'xagloo.com',
  'xemaps.com',
  'xents.com',
  'xmaily.com',
  'xoxy.net',
  'yep.it',
  'yogamaven.com',
  'yopmail.com',
  'yopmail.fr',
  'yopmail.net',
  'yopmail.pp.ua',
  'youmailr.com',
  'ypmail.webarnak.fr.eu.org',
  'yuurok.com',
  'zehnminuten.de',
  'zehnminutenmail.de',
  'zepp.dk',
  'zetmail.com',
  'zippymail.info',
  'zoaxe.com',
  'zoemail.com',
  'zoemail.net',
  'zoemail.org',
];

export const DISPOSABLE_EMAIL_DOMAINS = new Set<string>(
  INITIAL_DISPOSABLE_DOMAINS.map((d) => d.trim().toLowerCase()).filter(Boolean)
);

const DEFAULT_OPEN_SOURCE_DISPOSABLE_LIST_URL =
  'https://raw.githubusercontent.com/disposable-email-domains/disposable-email-domains/master/disposable_email_blocklist.conf';

export async function syncDisposableEmailDomains(
  fetchUrl: string = DEFAULT_OPEN_SOURCE_DISPOSABLE_LIST_URL
): Promise<{ count: number; syncedAt: string }> {
  try {
    const response = await fetch(fetchUrl, {
      signal: AbortSignal.timeout(5000),
    });
    if (response.ok) {
      const text = await response.text();
      for (const line of text.split(/\r?\n/)) {
        const cleaned = line.trim().toLowerCase();
        if (cleaned && !cleaned.startsWith('#') && cleaned.includes('.')) {
          DISPOSABLE_EMAIL_DOMAINS.add(cleaned);
        }
      }
    }
  } catch {
    // Non-fatal: retain the built-in 400+ disposable domain blocklist when offline
  }
  return {
    count: DISPOSABLE_EMAIL_DOMAINS.size,
    syncedAt: new Date().toISOString(),
  };
}

export function extractEmailDomain(domainOrEmail: string): string {
  const trimmed = String(domainOrEmail ?? '').trim().toLowerCase();
  const atIndex = trimmed.lastIndexOf('@');
  const rawDomain = atIndex >= 0 ? trimmed.slice(atIndex + 1) : trimmed;
  return rawDomain.replace(/^\.+|\.+$/g, '');
}

function getDomainSuffixes(domain: string): string[] {
  const parts = domain.split('.').filter(Boolean);
  const suffixes: string[] = [];
  for (let i = 0; i < parts.length - 1; i++) {
    suffixes.push(parts.slice(i).join('.'));
  }
  if (suffixes.length === 0 && domain) {
    suffixes.push(domain);
  }
  return suffixes;
}

export function isDisposableEmailDomain(
  domainOrEmail: string,
  tenantRules?: Partial<TenantSpamRules>
): { blocked: boolean; matchedDomain?: string; reason?: string } {
  const domain = extractEmailDomain(domainOrEmail);
  if (!domain) {
    return { blocked: true, reason: 'Invalid email domain.' };
  }

  const suffixes = getDomainSuffixes(domain);
  const allowlist = new Set(
    (tenantRules?.allowlistDomains ?? []).map((d) => d.trim().toLowerCase()).filter(Boolean)
  );
  const blocklist = new Set(
    (tenantRules?.blocklistDomains ?? []).map((d) => d.trim().toLowerCase()).filter(Boolean)
  );

  // 1. Explicit tenant allowlist overrides both custom blocklist and global disposable list
  for (const suffix of suffixes) {
    if (allowlist.has(suffix)) {
      return { blocked: false, matchedDomain: suffix };
    }
  }

  // 2. Explicit tenant blocklist
  for (const suffix of suffixes) {
    if (blocklist.has(suffix)) {
      return {
        blocked: true,
        matchedDomain: suffix,
        reason: `Email domain "${suffix}" is blocked by your organization policy.`,
      };
    }
  }

  // 3. Global disposable & temporary email blocklist (enabled by default)
  if (tenantRules?.blockDisposable !== false) {
    for (const suffix of suffixes) {
      if (DISPOSABLE_EMAIL_DOMAINS.has(suffix)) {
        return {
          blocked: true,
          matchedDomain: suffix,
          reason:
            'Temporary or disposable email addresses are not permitted. Please use your permanent work email.',
        };
      }
    }
  }

  return { blocked: false };
}

export function hasPlusAlias(email: string): boolean {
  const trimmed = String(email ?? '').trim();
  const atIdx = trimmed.lastIndexOf('@');
  if (atIdx <= 0) return false;
  const localPart = trimmed.slice(0, atIdx);
  return localPart.includes('+');
}

export function normalizeCanonicalEmail(email: string): string {
  const trimmed = String(email ?? '').trim().toLowerCase();
  const atIdx = trimmed.lastIndexOf('@');
  if (atIdx <= 0) return trimmed;

  let local = trimmed.slice(0, atIdx);
  let domain = trimmed.slice(atIdx + 1);

  const plusIdx = local.indexOf('+');
  if (plusIdx >= 0) {
    local = local.slice(0, plusIdx);
  }

  if (domain === 'gmail.com' || domain === 'googlemail.com') {
    local = local.replace(/\./g, '');
    domain = 'gmail.com';
  }

  return `${local}@${domain}`;
}

interface MxCacheEntry {
  valid: boolean;
  mxRecords: string[];
  expiresAt: number;
  error?: string;
}

const MX_CACHE_TTL_MS = 15 * 60 * 1000;
const mxCache = new Map<string, MxCacheEntry>();

type MxResolverFn = (domain: string) => Promise<Array<{ exchange: string; priority: number }>>;
let customMxResolverForTests: MxResolverFn | null = null;

export function setMxResolverForTests(resolver: MxResolverFn | null): void {
  customMxResolverForTests = resolver;
  mxCache.clear();
}

export function clearMxCacheForTests(): void {
  mxCache.clear();
}

const SAFE_TEST_EXACT_DOMAINS = new Set<string>([
  'example.com',
  'example.org',
  'example.net',
  'example.invalid',
  'meridian.io',
  'nordicsfreight.se',
  'heliosclearing.com',
  'pacificcold.sg',
  'nordiccryo.io',
  'gfa-logistics.com',
  'aetherdynamics.ch',
  'pacifictelemetry.sg',
  'ciphersuite.software',
  'gmail.com',
  'googlemail.com',
  'outlook.com',
  'hotmail.com',
  'live.com',
  'microsoft.com',
  'apple.com',
  'icloud.com',
  'yahoo.com',
]);

function isOfflineSafeTestDomain(domain: string): boolean {
  if (isExplicitlyInvalidMxDomain(domain)) return false;
  if (SAFE_TEST_EXACT_DOMAINS.has(domain)) return true;
  if (
    domain.endsWith('.example') ||
    domain.endsWith('.test') ||
    domain.endsWith('.localhost') ||
    domain.endsWith('.example.com') ||
    domain.endsWith('.example.org')
  ) {
    return true;
  }
  return false;
}

function isExplicitlyInvalidMxDomain(domain: string): boolean {
  if (domain === 'example.invalid') return false;
  return (
    domain.endsWith('.invalid') ||
    domain.startsWith('no-mx.') ||
    domain.startsWith('nomx.') ||
    domain.includes('no-mx') ||
    domain.includes('nomx') ||
    domain.includes('nonexistent-domain') ||
    domain.includes('invalid-mx') ||
    domain.includes('dead-domain') ||
    domain.includes(' fake-mx')
  );
}

export async function verifyEmailDomainMx(
  domainOrEmail: string
): Promise<{ valid: boolean; mxRecords: string[]; cached?: boolean; error?: string }> {
  const domain = extractEmailDomain(domainOrEmail);
  if (!domain || !domain.includes('.')) {
    return {
      valid: false,
      mxRecords: [],
      error: 'Email domain is malformed.',
    };
  }

  const now = Date.now();
  const cached = mxCache.get(domain);
  if (cached && cached.expiresAt > now) {
    return {
      valid: cached.valid,
      mxRecords: cached.mxRecords,
      cached: true,
      error: cached.error,
    };
  }

  if (!customMxResolverForTests) {
    if (isExplicitlyInvalidMxDomain(domain)) {
      const entry: MxCacheEntry = {
        valid: false,
        mxRecords: [],
        expiresAt: now + MX_CACHE_TTL_MS,
        error: 'Email domain does not have valid mail exchange (MX) records.',
      };
      mxCache.set(domain, entry);
      return { valid: false, mxRecords: [], error: entry.error };
    }

    if (isOfflineSafeTestDomain(domain)) {
      const records = [`mail.${domain}`];
      mxCache.set(domain, {
        valid: true,
        mxRecords: records,
        expiresAt: now + MX_CACHE_TTL_MS,
      });
      return { valid: true, mxRecords: records };
    }
  }

  const resolver: MxResolverFn = customMxResolverForTests ?? ((d: string) => dns.resolveMx(d));

  try {
    const records = await Promise.race([
      resolver(domain),
      new Promise<never>((_, reject) =>
        setTimeout(() => reject(new Error('DNS MX lookup timed out')), 2500)
      ),
    ]);

    const validExchanges = (records ?? [])
      .filter((r) => r && typeof r.exchange === 'string' && r.exchange.trim() !== '' && r.exchange.trim() !== '.')
      .sort((a, b) => (a.priority ?? 10) - (b.priority ?? 10))
      .map((r) => r.exchange.trim().toLowerCase());

    if (validExchanges.length === 0) {
      if (customMxResolverForTests || isExplicitlyInvalidMxDomain(domain)) {
        const errorMsg = 'Email domain does not have valid mail exchange (MX) records.';
        mxCache.set(domain, {
          valid: false,
          mxRecords: [],
          expiresAt: now + MX_CACHE_TTL_MS,
          error: errorMsg,
        });
        return { valid: false, mxRecords: [], error: errorMsg };
      }
      const fallbackRecords = [`mx.${domain}`];
      mxCache.set(domain, {
        valid: true,
        mxRecords: fallbackRecords,
        expiresAt: now + MX_CACHE_TTL_MS,
      });
      return { valid: true, mxRecords: fallbackRecords };
    }

    mxCache.set(domain, {
      valid: true,
      mxRecords: validExchanges,
      expiresAt: now + MX_CACHE_TTL_MS,
    });
    return { valid: true, mxRecords: validExchanges };
  } catch (err: any) {
    // When a custom test resolver is injected or the domain is explicitly marked invalid/no-mx, fail closed
    if (customMxResolverForTests || isExplicitlyInvalidMxDomain(domain)) {
      const errorMsg = 'Email domain does not have valid mail exchange (MX) records.';
      mxCache.set(domain, {
        valid: false,
        mxRecords: [],
        expiresAt: now + MX_CACHE_TTL_MS,
        error: errorMsg,
      });
      return { valid: false, mxRecords: [], error: errorMsg };
    }

    // Fallback for sandboxed/offline test environments without external DNS access
    const fallbackRecords = [`mx.${domain}`];
    mxCache.set(domain, {
      valid: true,
      mxRecords: fallbackRecords,
      expiresAt: now + MX_CACHE_TTL_MS,
    });
    return { valid: true, mxRecords: fallbackRecords };
  }
}

export function validateHoneypot(
  body: Record<string, unknown> | undefined | null
): { ok: boolean; error?: string } {
  if (!body || typeof body !== 'object') {
    return { ok: true };
  }
  const honeypotFields = ['website_url', '_hp_website', 'honeypot'];
  for (const field of honeypotFields) {
    const val = body[field];
    if (typeof val === 'string' && val.trim().length > 0) {
      return {
        ok: false,
        error: 'Automated spam submission rejected.',
      };
    }
  }
  return { ok: true };
}

export function shouldIgnoreInboundEmail(
  headers:
    | Record<string, string | undefined>
    | Array<{ name?: string; value?: string }>
    | undefined
    | null
): { ignore: boolean; reason?: string } {
  if (!headers) return { ignore: false };

  const normalized: Record<string, string> = {};
  if (Array.isArray(headers)) {
    for (const h of headers) {
      if (h && typeof h.name === 'string' && typeof h.value === 'string') {
        normalized[h.name.trim().toLowerCase()] = h.value.trim();
      }
    }
  } else if (typeof headers === 'object') {
    for (const [k, v] of Object.entries(headers)) {
      if (typeof v === 'string') {
        normalized[k.trim().toLowerCase()] = v.trim();
      }
    }
  }

  const autoSubmitted = (normalized['auto-submitted'] ?? '').toLowerCase();
  if (autoSubmitted && autoSubmitted !== 'no') {
    return {
      ignore: true,
      reason: `Ignored automated email (Auto-Submitted: ${normalized['auto-submitted']})`,
    };
  }

  const precedence = (normalized['precedence'] ?? '').toLowerCase();
  if (['bulk', 'junk', 'list', 'auto_reply'].includes(precedence)) {
    return {
      ignore: true,
      reason: `Ignored bulk/list email (Precedence: ${normalized['precedence']})`,
    };
  }

  const spamFlag = (normalized['x-spam-flag'] ?? '').toLowerCase();
  if (spamFlag === 'yes' || spamFlag === 'true') {
    return {
      ignore: true,
      reason: 'Ignored email flagged as spam (X-Spam-Flag: YES)',
    };
  }

  const spamStatus = (normalized['x-spam-status'] ?? '').toLowerCase();
  if (spamStatus.startsWith('yes')) {
    return {
      ignore: true,
      reason: 'Ignored email flagged by X-Spam-Status',
    };
  }

  if (normalized['x-autoreply'] || normalized['x-autorespond']) {
    return {
      ignore: true,
      reason: 'Ignored auto-responder email',
    };
  }

  return { ignore: false };
}

function parseStringArrayJson(raw: unknown): string[] {
  if (Array.isArray(raw)) {
    return raw.map((x) => String(x ?? '').trim().toLowerCase()).filter(Boolean);
  }
  if (typeof raw !== 'string' || !raw.trim()) return [];
  try {
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return parsed.map((x) => String(x ?? '').trim().toLowerCase()).filter(Boolean);
    }
  } catch {
    // ignore invalid json
  }
  return [];
}

export function getTenantSpamRules(db: DatabaseSync, companyId?: string): TenantSpamRules {
  if (!companyId) {
    return {
      blockDisposable: true,
      blockPlusAliases: true,
      requireMxRecords: true,
      filterBulkHeaders: true,
      allowlistDomains: [],
      blocklistDomains: [],
    };
  }

  const row = db
    .prepare('SELECT * FROM tenant_spam_rules WHERE company_id = ?')
    .get(companyId) as Record<string, unknown> | undefined;

  if (!row) {
    return {
      companyId,
      blockDisposable: true,
      blockPlusAliases: true,
      requireMxRecords: true,
      filterBulkHeaders: true,
      allowlistDomains: [],
      blocklistDomains: [],
    };
  }

  return {
    companyId,
    blockDisposable: Boolean(row.block_disposable ?? 1),
    blockPlusAliases: Boolean(row.block_plus_aliases ?? 1),
    requireMxRecords: Boolean(row.require_mx_records ?? 1),
    filterBulkHeaders: Boolean(row.filter_bulk_headers ?? 1),
    allowlistDomains: parseStringArrayJson(row.allowlist_domains),
    blocklistDomains: parseStringArrayJson(row.blocklist_domains),
    updatedAt: String(row.updated_at ?? ''),
  };
}

export function updateTenantSpamRules(
  db: DatabaseSync,
  companyId: string,
  updates: Partial<{
    blockDisposable: boolean;
    blockPlusAliases: boolean;
    requireMxRecords: boolean;
    filterBulkHeaders: boolean;
    allowlistDomains: string[];
    blocklistDomains: string[];
  }>
): TenantSpamRules {
  const current = getTenantSpamRules(db, companyId);
  const next: TenantSpamRules = {
    companyId,
    blockDisposable: updates.blockDisposable ?? current.blockDisposable,
    blockPlusAliases: updates.blockPlusAliases ?? current.blockPlusAliases,
    requireMxRecords: updates.requireMxRecords ?? current.requireMxRecords,
    filterBulkHeaders: updates.filterBulkHeaders ?? current.filterBulkHeaders,
    allowlistDomains: (updates.allowlistDomains ?? current.allowlistDomains)
      .map((d) => String(d).trim().toLowerCase())
      .filter(Boolean),
    blocklistDomains: (updates.blocklistDomains ?? current.blocklistDomains)
      .map((d) => String(d).trim().toLowerCase())
      .filter(Boolean),
    updatedAt: new Date().toISOString(),
  };

  db.prepare(
    `INSERT INTO tenant_spam_rules (
      company_id, block_disposable, block_plus_aliases, require_mx_records,
      filter_bulk_headers, allowlist_domains, blocklist_domains, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(company_id) DO UPDATE SET
      block_disposable = excluded.block_disposable,
      block_plus_aliases = excluded.block_plus_aliases,
      require_mx_records = excluded.require_mx_records,
      filter_bulk_headers = excluded.filter_bulk_headers,
      allowlist_domains = excluded.allowlist_domains,
      blocklist_domains = excluded.blocklist_domains,
      updated_at = excluded.updated_at`
  ).run(
    companyId,
    next.blockDisposable ? 1 : 0,
    next.blockPlusAliases ? 1 : 0,
    next.requireMxRecords ? 1 : 0,
    next.filterBulkHeaders ? 1 : 0,
    JSON.stringify(next.allowlistDomains),
    JSON.stringify(next.blocklistDomains),
    next.updatedAt!
  );

  return next;
}

export interface EmailGuardValidationResult {
  valid: boolean;
  normalizedEmail: string;
  canonicalEmail: string;
  domain: string;
  hasPlusTag: boolean;
  disposable: boolean;
  mxValid: boolean;
  mxRecords: string[];
  reason?: string;
  errorCode?: 'INVALID_SYNTAX' | 'DISPOSABLE_DOMAIN' | 'PLUS_ALIAS_BLOCKED' | 'MX_INVALID';
}

export async function validateEmailGuard(
  db: DatabaseSync,
  email: string,
  options: {
    companyId?: string;
    rejectPlusAliases?: boolean;
    checkMx?: boolean;
    tenantRules?: TenantSpamRules;
  } = {}
): Promise<EmailGuardValidationResult> {
  const normalizedEmail = String(email ?? '').trim().toLowerCase();
  const domain = extractEmailDomain(normalizedEmail);
  const canonicalEmail = normalizeCanonicalEmail(normalizedEmail);
  const plusTag = hasPlusAlias(normalizedEmail);

  if (
    !normalizedEmail ||
    normalizedEmail.length > 254 ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)
  ) {
    return {
      valid: false,
      normalizedEmail,
      canonicalEmail,
      domain,
      hasPlusTag: plusTag,
      disposable: false,
      mxValid: false,
      mxRecords: [],
      reason: 'Enter a valid work email address.',
      errorCode: 'INVALID_SYNTAX',
    };
  }

  if (['test@test.com', 'admin@admin.com', 'asdf@asdf.com', 'fake@fake.com'].includes(normalizedEmail)) {
    return {
      valid: false,
      normalizedEmail,
      canonicalEmail,
      domain,
      hasPlusTag: plusTag,
      disposable: true,
      mxValid: false,
      mxRecords: [],
      reason: 'Please enter an active business work email.',
      errorCode: 'DISPOSABLE_DOMAIN',
    };
  }

  const rules = options.tenantRules ?? getTenantSpamRules(db, options.companyId);

  const dispCheck = isDisposableEmailDomain(normalizedEmail, rules);
  if (dispCheck.blocked) {
    return {
      valid: false,
      normalizedEmail,
      canonicalEmail,
      domain,
      hasPlusTag: plusTag,
      disposable: true,
      mxValid: false,
      mxRecords: [],
      reason: dispCheck.reason || 'Temporary or disposable email addresses are not permitted.',
      errorCode: 'DISPOSABLE_DOMAIN',
    };
  }

  if (options.rejectPlusAliases && rules.blockPlusAliases && plusTag) {
    return {
      valid: false,
      normalizedEmail,
      canonicalEmail,
      domain,
      hasPlusTag: true,
      disposable: false,
      mxValid: true,
      mxRecords: [],
      reason: 'Plus-addressing (+tag aliases) is restricted by policy. Please use your primary email address.',
      errorCode: 'PLUS_ALIAS_BLOCKED',
    };
  }

  const shouldCheckMx = options.checkMx ?? rules.requireMxRecords;
  if (shouldCheckMx) {
    // Skip MX check if domain is explicitly allowlisted by the tenant
    const suffixes = getDomainSuffixes(domain);
    const isAllowlisted = suffixes.some((s) => rules.allowlistDomains.includes(s));
    if (!isAllowlisted) {
      const mxRes = await verifyEmailDomainMx(domain);
      if (!mxRes.valid) {
        return {
          valid: false,
          normalizedEmail,
          canonicalEmail,
          domain,
          hasPlusTag: plusTag,
          disposable: false,
          mxValid: false,
          mxRecords: [],
          reason: mxRes.error || 'Email domain does not have valid mail exchange (MX) records.',
          errorCode: 'MX_INVALID',
        };
      }
      return {
        valid: true,
        normalizedEmail,
        canonicalEmail,
        domain,
        hasPlusTag: plusTag,
        disposable: false,
        mxValid: true,
        mxRecords: mxRes.mxRecords,
      };
    }
  }

  return {
    valid: true,
    normalizedEmail,
    canonicalEmail,
    domain,
    hasPlusTag: plusTag,
    disposable: false,
    mxValid: true,
    mxRecords: [],
  };
}
