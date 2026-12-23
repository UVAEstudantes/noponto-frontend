import { View } from "react-native";
import SelectModalLinhas from "@/src/components/linhasComponents/selectModalLinhas";

interface Props {
  modal: string | null;
  setModal: (modal: string) => void;
}

// Tela Linhas e Horarios usa o mesmo seletor da lista de linhas
// do mapa, sem a parte de favorito: so traduz os nomes que esta
// tela guarda (Onibus, Barcas) para os ids do seletor.
const OPCOES = [
  { id: "onibus", nome: "Ônibus", valor: "Onibus" },
  { id: "brt", nome: "BRT", valor: "BRT" },
  { id: "trem", nome: "Trem", valor: "Trem" },
  { id: "metro", nome: "Metrô", valor: "Metro" },
  { id: "vlt", nome: "VLT", valor: "VLT" },
  { id: "barca", nome: "Barcas", valor: "Barcas" },
];
const normalizar = (v?: string | null) =>
  (v ?? "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");

export default function SelectTransporte(props: Props) {
  const selecionada = OPCOES.find(
    (item) => normalizar(item.valor) === normalizar(props.modal),
  );
  return (
    <View style={{ marginTop: 24, width: "94%", alignSelf: "center" }}>
      <SelectModalLinhas
        opcoes={OPCOES}
        selecionadoId={selecionada?.id ?? null}
        onSelecionar={(id) => {
          const opcao = OPCOES.find((item) => item.id === id);
          if (opcao) props.setModal(opcao.valor);
        }}
      />
    </View>
  );
}
