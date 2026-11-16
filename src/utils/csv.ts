export function parseCsvDocument(csv: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let value = '';
  let quoted = false;
  let afterQuote = false;
  const input = csv.replace(/^\uFEFF/, '');

  for (let index = 0; index < input.length; index += 1) {
    const character = input[index];

    if (quoted) {
      if (character === '"') {
        if (input[index + 1] === '"') {
          value += '"';
          index += 1;
        } else {
          quoted = false;
        }
      } else {
        value += character;
      }
      continue;
    }

    if (afterQuote) {
      if (character === ',') {
        row.push(value);
        value = '';
        afterQuote = false;
      } else if (character === '\n' || character === '\r') {
        if (character === '\r' && input[index + 1] === '\n') index += 1;
        row.push(value);
        if (row.some((cell) => cell.trim() !== '')) rows.push(row);
        row = [];
        value = '';
        afterQuote = false;
      } else {
        throw new Error('The CSV file contains characters after a quoted value.');
      }
    } else if (character === '"' && value === '') {
      quoted = true;
    } else if (character === '"') {
      throw new Error('The CSV file contains an unexpected quote.');
    } else if (character === ',') {
      row.push(value);
      value = '';
    } else if (character === '\n' || character === '\r') {
      if (character === '\r' && input[index + 1] === '\n') index += 1;
      row.push(value);
      if (row.some((cell) => cell.trim() !== '')) rows.push(row);
      row = [];
      value = '';
      afterQuote = false;
    } else {
      value += character;
    }
  }

  if (quoted) throw new Error('The CSV file contains an unclosed quoted value.');
  row.push(value);
  if (row.some((cell) => cell.trim() !== '')) rows.push(row);
  return rows;
}
