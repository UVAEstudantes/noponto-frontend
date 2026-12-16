// Logica pura dos seletores personalizados de horario e data.

export function formatarHora(hora: number, minuto: number): string {
  return `${String(hora).padStart(2, '0')}:${String(minuto).padStart(2, '0')}`;
}

export function partesHora(horaLocal: string): { hora: number; minuto: number } {
  const [hora, minuto] = horaLocal.split(':').map(Number);
  return {
    hora: Number.isInteger(hora) && hora >= 0 && hora <= 23 ? hora : 8,
    minuto: Number.isInteger(minuto) && minuto >= 0 && minuto <= 59 ? minuto : 0,
  };
}

export function formatarDataLocal(ano: number, mes: number, dia: number): string {
  return `${ano}-${String(mes + 1).padStart(2, '0')}-${String(dia).padStart(2, '0')}`;
}

export function partesData(dataLocal: string | null, hoje: Date): { ano: number; mes: number; dia: number } {
  const partes = dataLocal?.split('-').map(Number);
  if (partes?.length === 3 && partes.every(Number.isInteger)) {
    return { ano: partes[0], mes: partes[1] - 1, dia: partes[2] };
  }
  return { ano: hoje.getFullYear(), mes: hoje.getMonth(), dia: hoje.getDate() };
}

// Grade do mes comecando no domingo; null marca posicao fora do mes.
export function gradeDoMes(ano: number, mes: number): (number | null)[] {
  const primeiroDiaSemana = new Date(ano, mes, 1).getDay();
  const diasNoMes = new Date(ano, mes + 1, 0).getDate();
  const grade: (number | null)[] = Array.from({ length: primeiroDiaSemana }, () => null);
  for (let dia = 1; dia <= diasNoMes; dia++) grade.push(dia);
  while (grade.length % 7 !== 0) grade.push(null);
  return grade;
}

export function dataPassada(ano: number, mes: number, dia: number, hoje: Date): boolean {
  return formatarDataLocal(ano, mes, dia) < formatarDataLocal(hoje.getFullYear(), hoje.getMonth(), hoje.getDate());
}

export function deslocarMes(ano: number, mes: number, delta: number): { ano: number; mes: number } {
  const data = new Date(ano, mes + delta, 1);
  return { ano: data.getFullYear(), mes: data.getMonth() };
}

// Indice da roleta para um deslocamento de rolagem, limitado aos valores existentes.
export function indiceRoleta(deslocamento: number, alturaItem: number, total: number): number {
  if (!Number.isFinite(deslocamento) || alturaItem <= 0 || total <= 0) return 0;
  return Math.min(Math.max(Math.round(deslocamento / alturaItem), 0), total - 1);
}
