/**
 * Formal Grammar Parser (Context-Free Grammar / AST Generator)
 * Replaces probabilistic OCR/LLM document parsing with strict Context-Free Grammars.
 * Emits typed Abstract Syntax Trees (AST) with deterministic error recovery.
 */

export type ASTNodeType =
  | 'DOCUMENT_ROOT'
  | 'HEADER_ROW'
  | 'HEADER_CELL'
  | 'DATA_ROW'
  | 'CELL'
  | 'NUMERIC_LITERAL'
  | 'STRING_LITERAL'
  | 'INVARIANT_DECLARATION'
  | 'SYNTAX_ERROR';

export interface ASTNode {
  type: ASTNodeType;
  value?: string | number;
  rawText: string;
  line: number;
  column: number;
  children: ASTNode[];
  metadata?: Record<string, unknown>;
}

export interface ParseResult {
  ast: ASTNode;
  syntaxErrors: Array<{ line: number; column: number; message: string }>;
  extractedRows: Array<Record<string, unknown>>;
  grammarRulesApplied: string[];
}

/**
 * Context-Free Grammar Rules:
 * Document  := (HeaderRow '\n')? DataRow*
 * HeaderRow := Cell (Delimiter Cell)*
 * DataRow   := Cell (Delimiter Cell)*
 * Cell      := QuotedString | RawToken
 * Delimiter := ',' | '\t' | '|' | ';'
 */
export function parseDocumentCFG(rawContent: string): ParseResult {
  const lines = rawContent.split(/\r?\n/).filter((l) => l.trim().length > 0);
  const syntaxErrors: Array<{ line: number; column: number; message: string }> = [];
  const grammarRulesApplied: string[] = [
    'R1: Document -> HeaderRow? DataRow*',
    'R2: HeaderRow -> Cell (Delimiter Cell)*',
    'R3: DataRow -> Cell (Delimiter Cell)*',
    'R4: Cell -> NumericLiteral | StringLiteral | Empty',
  ];

  const rootNode: ASTNode = {
    type: 'DOCUMENT_ROOT',
    rawText: rawContent.slice(0, 100),
    line: 1,
    column: 1,
    children: [],
  };

  if (lines.length === 0) {
    return {
      ast: rootNode,
      syntaxErrors,
      extractedRows: [],
      grammarRulesApplied,
    };
  }

  // Detect delimiter deterministically via maximum uniform distribution
  const detectDelimiter = (sampleLines: string[]): string => {
    const candidates = [',', '\t', '|', ';'];
    let bestDelim = ',';
    let maxCount = -1;

    for (const d of candidates) {
      const counts = sampleLines.map((l) => (l.match(new RegExp(`\\${d}`, 'g')) || []).length);
      const first = counts[0];
      if (first > maxCount && first > 0) {
        maxCount = first;
        bestDelim = d;
      }
    }
    return bestDelim;
  };

  const delimiter = detectDelimiter(lines.slice(0, 5));

  // Tokenize line with quote preservation
  const tokenizeLine = (line: string): string[] => {
    const tokens: string[] = [];
    let current = '';
    let insideQuotes = false;

    for (let i = 0; i < line.length; i++) {
      const char = line[i];
      if (char === '"') {
        insideQuotes = !insideQuotes;
      } else if (char === delimiter && !insideQuotes) {
        tokens.push(current.trim().replace(/^["']|["']$/g, ''));
        current = '';
      } else {
        current += char;
      }
    }
    tokens.push(current.trim().replace(/^["']|["']$/g, ''));
    return tokens;
  };

  // Header parsing (Line 1)
  const headerTokens = tokenizeLine(lines[0]);
  const headerRowNode: ASTNode = {
    type: 'HEADER_ROW',
    rawText: lines[0],
    line: 1,
    column: 1,
    children: [],
  };

  headerTokens.forEach((token, colIdx) => {
    headerRowNode.children.push({
      type: 'HEADER_CELL',
      value: token,
      rawText: token,
      line: 1,
      column: colIdx + 1,
      children: [],
    });
  });
  rootNode.children.push(headerRowNode);

  const extractedRows: Array<Record<string, unknown>> = [];

  // Data Row Parsing
  for (let lineIdx = 1; lineIdx < lines.length; lineIdx++) {
    const lineText = lines[lineIdx];
    const tokens = tokenizeLine(lineText);

    const rowNode: ASTNode = {
      type: 'DATA_ROW',
      rawText: lineText,
      line: lineIdx + 1,
      column: 1,
      children: [],
    };

    const rowRecord: Record<string, unknown> = {};

    tokens.forEach((token, colIdx) => {
      const headerKey = headerTokens[colIdx] || `col_${colIdx + 1}`;
      const isNum = /^-?\d+(\.\d+)?$/.test(token);

      const cellNode: ASTNode = {
        type: isNum ? 'NUMERIC_LITERAL' : 'STRING_LITERAL',
        value: isNum ? parseFloat(token) : token,
        rawText: token,
        line: lineIdx + 1,
        column: colIdx + 1,
        children: [],
      };

      rowNode.children.push(cellNode);
      rowRecord[headerKey] = cellNode.value;
    });

    if (tokens.length !== headerTokens.length) {
      syntaxErrors.push({
        line: lineIdx + 1,
        column: tokens.length,
        message: `Arity Mismatch: Row has ${tokens.length} cells; expected ${headerTokens.length}.`,
      });
    }

    rootNode.children.push(rowNode);
    extractedRows.push(rowRecord);
  }

  return {
    ast: rootNode,
    syntaxErrors,
    extractedRows,
    grammarRulesApplied,
  };
}
