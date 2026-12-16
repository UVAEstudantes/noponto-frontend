// Logica pura do ID de instalacao: um UUID gerado pelo proprio app,
// sem dado pessoal e sem identificador de hardware.

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const UUID_ZERO = '00000000-0000-0000-0000-000000000000';

export function ehInstalacaoIdValido(valor: unknown): valor is string {
  return (
    typeof valor === 'string' &&
    UUID.test(valor) &&
    valor.toLowerCase() !== UUID_ZERO
  );
}

// Reaproveita o primeiro ID salvo valido; so gera um novo se nao houver.
export function resolverInstalacaoId(
  salvos: readonly unknown[],
  gerar: () => string,
): string {
  for (const salvo of salvos) {
    if (ehInstalacaoIdValido(salvo)) return salvo;
  }
  return gerar();
}
