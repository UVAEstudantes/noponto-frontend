import { useTema } from "@/src/hooks/useTema";
import Skeleton from "@/src/components/ui/Skeleton";
import EstadoErro from "@/src/components/ui/EstadoErro";
import {
  Banknote, CreditCard, Wallet, Landmark, Smartphone, QrCode,
  HandCoins, Nfc, ScanQrCode, Ticket, TicketCheck,
  Coins, PiggyBank, CircleDollarSign, Receipt, WalletCards,
} from "lucide-react-native";
import { resolverTarifa, type TarifaResolvida } from "@/src/services/tarifas";
import { apresentarPagamento, type IconePagamento } from "@/src/utils/apresentacaoPagamento";
import { useEffect, useState } from "react";
import { Text, View } from "react-native";

interface Props {
  linhaId: string;
}

interface FormaPagamentoProps {
  label: string;
  cor: string;
  bgCor: string;
  bordaCor?: string;
  icon: React.ReactNode;
}

function Tag({ label, cor, bgCor, bordaCor, icon }: FormaPagamentoProps) {
  return (
    <View
      className="flex-row items-center px-3 py-1 rounded-full mr-2 mb-2"
      style={{
        backgroundColor: bgCor,
        borderWidth: bordaCor ? 1 : 0,
        borderColor: bordaCor,
      }}
    >
      {icon}
      <Text className="text-xs font-semibold ml-1.5" style={{ color: cor }}>
        {label}
      </Text>
    </View>
  );
}

const iconesPagamento = {
  "credit-card": CreditCard, wallet: Wallet, banknote: Banknote,
  landmark: Landmark, smartphone: Smartphone, "qr-code": QrCode,
  "hand-coins": HandCoins, nfc: Nfc, "scan-qr-code": ScanQrCode,
  ticket: Ticket, "ticket-check": TicketCheck, coins: Coins,
  "piggy-bank": PiggyBank, "circle-dollar-sign": CircleDollarSign,
  receipt: Receipt, "wallet-cards": WalletCards,
} satisfies Record<IconePagamento, typeof Wallet>;

export default function Tarifas(props: Props) {
  const { cores, temaAtual } = useTema();
  const isDark = temaAtual === "escuro";
  const [consulta, setConsulta] = useState<{
    linhaId: string; estado: "carregando" | "sucesso" | "erro"; dados: TarifaResolvida | null;
  }>({ linhaId: props.linhaId, estado: "carregando", dados: null });
  const [tentativa, setTentativa] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    let ativa = true;
    setConsulta({ linhaId: props.linhaId, estado: "carregando", dados: null });
    resolverTarifa(props.linhaId, controller.signal)
      .then((dados) => {
        if (ativa) setConsulta({ linhaId: props.linhaId, estado: "sucesso", dados });
      })
      .catch(() => {
        if (ativa) setConsulta({ linhaId: props.linhaId, estado: "erro", dados: null });
      });
    return () => { ativa = false; controller.abort(); };
  }, [props.linhaId, tentativa]);
  // Também bloqueia o valor anterior no render anterior à execução do effect.
  const estado = consulta.linhaId === props.linhaId ? consulta.estado : "carregando";
  const textoValor = estado === "erro" ? "Tarifa indisponível"
    : consulta.dados?.tarifa.valor == null ? "Sem valor registrado"
    : new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(consulta.dados!.tarifa.valor!);

  const pagamentos = estado === "sucesso" ? consulta.dados?.formasPagamento ?? [] : [];

  return (
    <View
      className="m-5 mt-0 rounded-2xl shadow-md overflow-hidden"
      style={{
        backgroundColor: cores.fundoCard,
        borderColor: cores.borda,
        borderWidth: 1,
      }}
    >
      {/* Tarifa */}
      <View
        className="p-4 flex-row items-center"
        style={{ borderBottomColor: cores.bordaSuave, borderBottomWidth: 1 }}
      >
        <Banknote color={cores.iconeSecundario} size={20} />
        <Text
          className="font-semibold ml-3 flex-1"
          style={{ color: cores.textoPrimario }}
        >
          Tarifa
        </Text>
        {estado === "carregando" ? (
          // Skeleton no lugar do valor: o card entra na hora e so o que
          // depende da rede espera, sem spinner nem texto de consulta.
          <Skeleton accessibilityLabel="Consultando tarifa"
            style={{ width: 76, height: 18, borderRadius: 6 }} />
        ) : (
          <Text accessibilityLiveRegion="polite" className="font-semibold"
            style={{ color: cores.textoPrimario, flexShrink: 1, textAlign: "right" }}>
            {textoValor}
          </Text>
        )}
      </View>

      {estado === "erro" && (
        <View style={{ paddingHorizontal: 16, paddingBottom: 12 }}>
          <EstadoErro compacto titulo="Tarifa indisponível"
            descricao="Não foi possível consultar o valor agora."
            aoTentarNovamente={() => {
              setConsulta({ linhaId: props.linhaId, estado: "carregando", dados: null });
              setTentativa((valor) => valor + 1);
            }} />
        </View>
      )}

      {/* Formas de pagamento */}
      <View className="p-4 flex-row flex-wrap">
        {estado === "carregando" && [92, 118, 76].map((largura) => (
          <Skeleton key={largura} accessibilityLabel="Consultando métodos de pagamento"
            style={{ width: largura, height: 26, borderRadius: 999, marginRight: 8, marginBottom: 8 }} />
        ))}
        {estado === "erro" && <Text style={{ color: cores.textoSecundario }}>Métodos de pagamento indisponíveis</Text>}
        {estado === "sucesso" && pagamentos.length === 0 &&
          <Text style={{ color: cores.textoSecundario }}>Métodos de pagamento não informados</Text>}
        {pagamentos.map((pagamento) => {
          const visual = apresentarPagamento(pagamento, cores.fundoCard, isDark);
          const Icon = iconesPagamento[visual.icone];
          return <Tag key={pagamento.id} label={pagamento.nome}
            cor={visual.cor} bgCor={visual.fundo} bordaCor={visual.borda}
            icon={<Icon color={visual.cor} size={14} />} />;
        })}
      </View>
    </View>
  );
}
