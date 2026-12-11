const stateCodes: Record<string, string> = {
  acre: 'AC', alagoas: 'AL', amapa: 'AP', amazonas: 'AM', bahia: 'BA', ceara: 'CE',
  'distrito federal': 'DF', 'espirito santo': 'ES', goias: 'GO', maranhao: 'MA',
  'mato grosso': 'MT', 'mato grosso do sul': 'MS', 'minas gerais': 'MG', para: 'PA',
  paraiba: 'PB', parana: 'PR', pernambuco: 'PE', piaui: 'PI', 'rio de janeiro': 'RJ',
  'rio grande do norte': 'RN', 'rio grande do sul': 'RS', rondonia: 'RO', roraima: 'RR',
  'santa catarina': 'SC', 'sao paulo': 'SP', sergipe: 'SE', tocantins: 'TO',
};

export function toBrazilianStateCode(value: string): string {
  const normalized = value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLocaleLowerCase('pt-BR');
  if (/^[a-z]{2}$/i.test(normalized)) return normalized.toUpperCase();
  return stateCodes[normalized] ?? '';
}

export function parseFuelLocation(value: string): { city: string; uf: string } {
  const parts = value.trim().split(/\s*[,/–—-]\s*/).filter(Boolean);
  if (parts.length < 2) return { city: value.trim(), uf: '' };
  const uf = toBrazilianStateCode(parts.at(-1) ?? '');
  return uf ? { city: parts.slice(0, -1).join(', ').trim(), uf } : { city: value.trim(), uf: '' };
}
