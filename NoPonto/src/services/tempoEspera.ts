// Tempo de espera para a tela: minutos enquanto e curto, hora e minuto
// quando passa de uma hora. Ninguem le "469 min" como espera real.
export function formatarTempoEspera(segundos?: number | null): string | null {
  if (segundos == null || !Number.isFinite(segundos)) return null;
  const minutos = Math.max(1, Math.ceil(segundos / 60));
  if (minutos < 60) return `${minutos} min`;
  const dias = Math.floor(minutos / 1440);
  const horas = Math.floor((minutos % 1440) / 60);
  const resto = minutos % 60;
  const parteHoras = horas > 0 ? `${horas}h${resto ? String(resto).padStart(2, "0") : ""}` : "";
  if (dias > 0) return parteHoras ? `${dias}d ${parteHoras}` : `${dias}d`;
  return parteHoras;
}
