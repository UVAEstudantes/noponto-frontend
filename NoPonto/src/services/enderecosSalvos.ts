import AsyncStorage from "@react-native-async-storage/async-storage";
export type IconeEndereco = "casa" | "trabalho" | "faculdade" | "escola" | "estrela" | "pin";
export interface EnderecoSalvo { id: string; nome: string; icone: IconeEndereco;
  latitude: number; longitude: number; detalhe?: string | null }
const CHAVE = "@enderecosSalvosRotas";
export async function carregarEnderecos(): Promise<EnderecoSalvo[]> {
  try { const bruto = await AsyncStorage.getItem(CHAVE);
    const lista = bruto ? JSON.parse(bruto) : [];
    return Array.isArray(lista) ? lista.filter((e) => e && e.nome &&
      Number.isFinite(e.latitude) && Number.isFinite(e.longitude)) : [];
  } catch { return []; }
}
export async function salvarEndereco(e: Omit<EnderecoSalvo, "id">): Promise<EnderecoSalvo[]> {
  const atuais = await carregarEnderecos();
  const novo = { ...e, id: `${Date.now()}` };
  const lista = [novo, ...atuais.filter((a) => a.nome.toLowerCase() !== e.nome.toLowerCase())].slice(0, 12);
  await AsyncStorage.setItem(CHAVE, JSON.stringify(lista)); return lista;
}
export async function removerEndereco(id: string): Promise<EnderecoSalvo[]> {
  const lista = (await carregarEnderecos()).filter((e) => e.id !== id);
  await AsyncStorage.setItem(CHAVE, JSON.stringify(lista)); return lista;
}
