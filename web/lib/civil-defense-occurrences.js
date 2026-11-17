/** @type {Array<[string, RegExp]>} */
const CATEGORY_RULES = [
  ["Alagamento e inundação", /ALAG|ENCHENT|INUND|TRANSBORD/],
  ["Encosta e deslizamento", /DESLIZ|BARREIRA|ENCOSTA|EROS/],
  ["Árvores", /ARVORE/],
  ["Edificações", /IMOVEL|EDIFIC|RACHAD|ESTRUT/],
  ["Proteção com lona", /LONA/],
];

const NEIGHBORHOOD_ALIASES = new Map([
  ["COHAB IBURA DE CIMA", "COHAB"],
  ["ALTO JOS DO PINHO", "ALTO JOSE DO PINHO"],
  ["CAMPO GRANE", "CAMPO GRANDE"],
  ["CORREGO JENIPAPO", "CORREGO DO JENIPAPO"],
  ["FUNDO", "FUNDAO"],
  ["GUAB", "GUABIRABA"],
  ["GUABIR", "GUABIRABA"],
  ["HIPDROMO", "HIPODROMO"],
  ["JIQU", "JIQUIA"],
  ["SITIO DOS PINTOS", "SITIO DOS PINTOS SAO BRAS"],
  ["VASC", "VASCO DA GAMA"],
  ["VASCO", "VASCO DA GAMA"],
]);

export const CIVIL_DEFENSE_CATEGORIES = [
  ...CATEGORY_RULES.map(([label]) => label),
  "Outros atendimentos",
];

/** @param {unknown} value */
export function normalizeTerritoryName(value) {
  const normalized = String(value ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^A-Za-z0-9]+/g, " ")
    .trim()
    .toLocaleUpperCase("pt-BR");
  return NEIGHBORHOOD_ALIASES.get(normalized) ?? normalized;
}

/** @param {unknown} value */
export function classifyCivilDefenseRecord(value) {
  const normalized = normalizeTerritoryName(value);
  return CATEGORY_RULES.find(([, pattern]) => pattern.test(normalized))?.[0] ?? "Outros atendimentos";
}

/**
 * Reads CSV records without retaining addresses or other row-level fields.
 * @param {string} source
 * @param {(row: string[]) => void} onRow
 */
export function readCsvRows(source, onRow) {
  const text = source.replace(/^\uFEFF/, "");
  const firstLine = text.slice(0, text.indexOf("\n") < 0 ? undefined : text.indexOf("\n"));
  const delimiter = firstLine.split(";").length > firstLine.split(",").length ? ";" : ",";
  /** @type {string[]} */
  let row = [];
  let field = "";
  let quoted = false;
  for (let index = 0; index < text.length; index += 1) {
    const character = text[index];
    if (character === '"') {
      if (quoted && text[index + 1] === '"') { field += '"'; index += 1; }
      else quoted = !quoted;
    } else if (character === delimiter && !quoted) {
      row.push(field);
      field = "";
    } else if ((character === "\n" || character === "\r") && !quoted) {
      if (character === "\r" && text[index + 1] === "\n") index += 1;
      row.push(field);
      if (row.some((value) => value.trim())) onRow(row);
      row = [];
      field = "";
    } else {
      field += character;
    }
  }
  if (quoted) throw new Error("CSV de atendimentos incompleto");
  row.push(field);
  if (row.some((value) => value.trim())) onRow(row);
}

/** @param {string} value */
function isoDate(value) {
  const trimmed = value.trim();
  const br = /^(\d{2})[/-](\d{2})[/-](\d{4})/.exec(trimmed);
  if (br) return `${br[3]}-${br[2]}-${br[1]}`;
  const iso = /^(\d{4}-\d{2}-\d{2})/.exec(trimmed);
  return iso?.[1] ?? null;
}

/**
 * @param {string} csv
 * @param {number} year
 * @param {Array<{code: string, name: string}>} neighborhoods
 */
export function aggregateCivilDefenseCsv(csv, year, neighborhoods) {
  if (!Number.isInteger(year) || year < 2014 || year > 2099) throw new Error("Ano de atendimentos não suportado");
  const codeByName = new Map(neighborhoods.map((item) => [normalizeTerritoryName(item.name), item.code]));
  /** @type {Map<string, {code: string, total: number, categories: Record<string, number>}>} */
  const records = new Map();
  let header = null;
  let matchedRecords = 0;
  let unmatchedRecords = 0;
  let lastRecordDate = null;
  let otherYearRecords = 0;
  readCsvRows(csv, (row) => {
    if (!header) {
      header = row.map(normalizeTerritoryName);
      for (const field of ["BAIRRO", "OCORRENCIA", "DATA"]) {
        if (!header.includes(field)) throw new Error(`CSV sem coluna ${field}`);
      }
      return;
    }
    const date = isoDate(row[header.indexOf("DATA")] ?? "");
    if (date && !date.startsWith(String(year))) { otherYearRecords += 1; return; }
    const name = row[header.indexOf("BAIRRO")] ?? "";
    const code = codeByName.get(normalizeTerritoryName(name));
    if (!code) { unmatchedRecords += 1; return; }
    if (date && (!lastRecordDate || date > lastRecordDate)) lastRecordDate = date;
    const category = classifyCivilDefenseRecord(row[header.indexOf("OCORRENCIA")] ?? "");
    const current = records.get(code) ?? { code, total: 0, categories: {} };
    current.total += 1;
    current.categories[category] = (current.categories[category] ?? 0) + 1;
    records.set(code, current);
    matchedRecords += 1;
  });
  if (!header) throw new Error("CSV de atendimentos vazio");
  if (otherYearRecords > 0 && matchedRecords === 0 && unmatchedRecords === 0) throw new Error(`O CSV não contém atendimentos de ${year}`);
  return {
    year,
    matchedRecords,
    unmatchedRecords,
    lastRecordDate,
    records: [...records.values()].sort((left, right) => left.code.localeCompare(right.code)),
  };
}
