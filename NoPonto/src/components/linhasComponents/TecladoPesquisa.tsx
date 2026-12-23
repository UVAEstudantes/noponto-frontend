import { CORES_RAMAIS_TREM } from "@/src/constants/coresRamalTrem";
import { LINHAS_BARCA_TECLADO, LINHAS_METRO_TECLADO, LINHAS_VLT_TECLADO } from "@/src/constants/linhasMetroVlt";
import { useTema } from "@/src/hooks/useTema";
import {
  ArrowBigUp,
  ChevronDown,
  Delete,
  Keyboard as KeyboardIcon,
  Search,
} from "lucide-react-native";
import React, { useEffect, useRef, useState } from "react";
import { BackHandler, DeviceEventEmitter, Pressable, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

type ModoShift = "off" | "shift" | "caps";

const INTERVALO_DUPLO_TOQUE_MS = 320;
const PREFIXOS = ["SV", "SN", "SP", "SR", "LECD"];
const LINHAS_LETRAS = [
  ["Q", "W", "E", "R", "T", "Y", "U", "I", "O", "P"],
  ["A", "S", "D", "F", "G", "H", "J", "K", "L"],
  ["⇧", "Z", "X", "C", "V", "B", "N", "M", "⌫"],
];
const LINHAS_SIMBOLOS = [
  ["1", "2", "3", "4", "5", "6", "7", "8", "9", "0"],
  ["@", "#", "$", "%", "&", "-", "+", "(", ")", "/"],
  ["*", '"', "'", ":", ";", "!", "?", "⌫"],
];
const RAMAIS = [
  [["Santa Cruz", "santa_cruz"], ["Japeri", "japeri"]],
  [["Deodoro", "deodoro"], ["Belford Roxo", "belford_roxo"]],
  [["Saracuruna", "saracuruna"], ["Vila Inhomirim", "vila_inhomirim"]],
  [["Guapimirim", "guapimirim"], ["Paracambi", "paracambi"]],
];

interface TeclaProps {
  label?: string;
  a11y: string;
  grow?: number;
  altura?: number;
  suave?: boolean;
  destacada?: boolean;
  accent?: string;
  selected?: boolean;
  icone?: React.ReactNode;
  aoTocar?: boolean;
  onPress: () => void;
  onPressInExtra?: () => void;
  onPressOutExtra?: () => void;
}

function Tecla({
  label, a11y, grow = 1, altura = 46, suave, destacada, accent, selected,
  icone, aoTocar, onPress, onPressInExtra, onPressOutExtra,
}: TeclaProps) {
  const { cores } = useTema();
  const [pressionada, setPressionada] = useState(false);
  const disparou = useRef(false);
  const fundo = destacada ? cores.fundoPrimario : suave ? cores.fundoSecundario : cores.fundoCard;
  const texto = destacada ? cores.textoSobrePrimario : cores.textoPrimario;
  return (
    <View
      style={{
        flex: grow, minWidth: 0, height: altura, margin: 3, borderRadius: 9,
        borderWidth: selected && accent ? 1.5 : 1,
        borderColor: selected && accent ? accent : cores.borda,
        backgroundColor: pressionada ? cores.fundoSecundario : fundo,
      }}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={a11y}
        accessibilityState={selected ? { selected: true } : undefined}
        android_ripple={{ color: cores.fundoPrimarioSuave }}
        onPressIn={() => {
          setPressionada(true);
          onPressInExtra?.();
          if (aoTocar) { disparou.current = true; onPress(); }
        }}
        onPressOut={() => { setPressionada(false); onPressOutExtra?.(); }}
        onPress={() => {
          if (disparou.current) { disparou.current = false; return; }
          onPress();
        }}
        style={{ flex: 1, borderRadius: 8, alignItems: "center", justifyContent: "center", paddingHorizontal: 4 }}
      >
        {icone ?? (
          <View pointerEvents="none" style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
            {accent && <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: accent }} />}
            <Text
              allowFontScaling={false}
              numberOfLines={1}
              style={{ color: texto, fontSize: 14, fontWeight: "700", flexShrink: 1 }}
            >
              {label}
            </Text>
          </View>
        )}
      </Pressable>
    </View>
  );
}

interface Props {
  visivel: boolean;
  /** "onibus" | "brt" | "trem" | "metro" | "vlt" | "barca" */
  modalId: string;
  value: string;
  onChange: (texto: string) => void;
  onFechar: () => void;
  onConfirmar?: () => void;
}

export default function TecladoPesquisa({ visivel, modalId, value, onChange, onFechar, onConfirmar }: Props) {
  const { cores } = useTema();
  const insets = useSafeAreaInsets();
  const [layoutGeral, setLayoutGeral] = useState(false);
  const [simbolos, setSimbolos] = useState(false);
  const [shiftModo, setShiftModo] = useState<ModoShift>("shift");
  const shiftRef = useRef<ModoShift>("shift");
  const ultimoShift = useRef(0);
  const textoRef = useRef(value);
  const onChangeRef = useRef(onChange);
  const esperaBackspace = useRef<ReturnType<typeof setTimeout> | null>(null);
  const repeticaoBackspace = useRef<ReturnType<typeof setInterval> | null>(null);
  const backspaceTocou = useRef(false);
  onChangeRef.current = onChange;
  textoRef.current = value;

  const definirShift = (modo: ModoShift) => {
    if (shiftRef.current === modo) return;
    shiftRef.current = modo;
    setShiftModo(modo);
  };

  const pararBackspace = () => {
    if (esperaBackspace.current) clearTimeout(esperaBackspace.current);
    if (repeticaoBackspace.current) clearInterval(repeticaoBackspace.current);
    esperaBackspace.current = null;
    repeticaoBackspace.current = null;
  };

  useEffect(() => {
    if (!visivel) { pararBackspace(); return; }
    definirShift(textoRef.current.length === 0 ? "shift" : "off");
    setLayoutGeral(false);
    setSimbolos(false);
  }, [visivel, modalId]);

  useEffect(() => {
    DeviceEventEmitter.emit("noponto:teclado-pesquisa-visivel", visivel);
    // Altura ocupada a partir da base da tela, para o card do tutorial
    // ficar acima do teclado. Fechado vale zero; aberto, o onLayout mede.
    if (!visivel) {
      DeviceEventEmitter.emit("noponto:teclado-pesquisa-altura", { origem: "linhas", altura: 0 });
    }
    return () => { DeviceEventEmitter.emit("noponto:teclado-pesquisa-visivel", false); };
  }, [visivel]);

  useEffect(() => () => {
    DeviceEventEmitter.emit("noponto:teclado-pesquisa-altura", { origem: "linhas", altura: 0 });
  }, []);

  useEffect(() => {
    if (!visivel) return;
    const sub = BackHandler.addEventListener("hardwareBackPress", () => { onFechar(); return true; });
    return () => sub.remove();
  }, [visivel, onFechar]);

  useEffect(() => () => pararBackspace(), []);

  const alterar = (texto: string) => {
    textoRef.current = texto;
    onChangeRef.current(texto);
  };
  const inserir = (t: string) => alterar(textoRef.current + t);
  const apagar = () => {
    const proximo = textoRef.current.slice(0, -1);
    alterar(proximo);
    if (proximo.length === 0 && shiftRef.current === "off") definirShift("shift");
  };
  const iniciarBackspace = () => {
    pararBackspace();
    backspaceTocou.current = true;
    apagar();
    esperaBackspace.current = setTimeout(() => {
      esperaBackspace.current = null;
      repeticaoBackspace.current = setInterval(apagar, 80);
    }, 350);
  };
  const digitar = (rotulo: string) => {
    const ehLetra = /^[A-Z]$/.test(rotulo);
    inserir(ehLetra && shiftRef.current === "off" ? rotulo.toLowerCase() : rotulo);
    if (ehLetra && shiftRef.current === "shift") definirShift("off");
  };
  const alternarShift = () => {
    const agora = Date.now();
    const duplo = agora - ultimoShift.current < INTERVALO_DUPLO_TOQUE_MS;
    ultimoShift.current = agora;
    if (duplo) definirShift("caps");
    else definirShift(shiftRef.current === "off" ? "shift" : "off");
  };

  if (!visivel) return null;

  const botoes = (rotulos: string[]) =>
    rotulos.map((rotulo, index) => {
      const ehLetra = !simbolos && /^[A-Z]$/.test(rotulo);
      const texto = ehLetra && shiftModo === "off" ? rotulo.toLowerCase() : rotulo;
      if (rotulo === "⌫") {
        return (
          <Tecla key={`${rotulo}-${index}`} a11y="Apagar último caractere" grow={1.5} suave
            icone={<Delete size={18} color={cores.iconeSecundario} />}
            onPressInExtra={iniciarBackspace} onPressOutExtra={pararBackspace}
            onPress={() => {
              if (backspaceTocou.current) { backspaceTocou.current = false; return; }
              apagar();
            }} />
        );
      }
      if (rotulo === "⇧") {
        return (
          <Tecla key={`${rotulo}-${index}`}
            a11y={shiftModo === "caps" ? "Caps lock ativo" : shiftModo === "shift" ? "Maiúscula ativa" : "Ativar maiúscula"}
            grow={1.5} suave destacada={shiftModo !== "off"}
            icone={<ArrowBigUp size={20}
              color={shiftModo !== "off" ? cores.textoSobrePrimario : cores.iconeSecundario}
              fill={shiftModo !== "off" ? cores.textoSobrePrimario : "none"} />}
            onPress={alternarShift} />
        );
      }
      return <Tecla key={`${rotulo}-${index}`} label={texto} a11y={`Digitar ${texto}`} aoTocar onPress={() => digitar(rotulo)} />;
    });

  const linhaInferior = [simbolos ? "ABC" : "?123", ",", "Espaço", ".", "Buscar"];
  const mostrarRamais = modalId === "trem" && !layoutGeral;
  const linhasTeclado = modalId === "metro" ? LINHAS_METRO_TECLADO
    : modalId === "vlt" ? LINHAS_VLT_TECLADO
    : modalId === "barca" ? LINHAS_BARCA_TECLADO : null;
  const mostrarLinhas = Boolean(linhasTeclado) && !layoutGeral;

  return (
    <View
      onLayout={(event) => {
        DeviceEventEmitter.emit("noponto:teclado-pesquisa-altura", {
          origem: "linhas",
          altura: event.nativeEvent.layout.height,
        });
      }}
      style={{
        position: "absolute", left: 0, right: 0, bottom: 0, zIndex: 60, elevation: 60,
        paddingHorizontal: 7, paddingTop: 6, paddingBottom: Math.max(insets.bottom, 6) + 4,
        backgroundColor: cores.fundoPainel, borderTopWidth: 1, borderColor: cores.borda,
      }}
    >
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "flex-end", gap: 8, marginBottom: 4 }}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={layoutGeral ? "Alternar para teclado padrão do modal" : "Alternar para teclado alfabético"}
          onPress={() => setLayoutGeral((v) => !v)}
          hitSlop={{ top: 6, bottom: 6 }}
          style={{
            minWidth: 48, height: 36, paddingHorizontal: 9, borderRadius: 10, borderWidth: 1,
            borderColor: layoutGeral ? cores.textoDestaque : cores.borda,
            backgroundColor: layoutGeral ? cores.fundoPrimarioSuave : cores.fundoCard,
            flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 4,
          }}
        >
          <KeyboardIcon size={16} color={cores.iconeSecundario} />
          <Text style={{ color: cores.textoPrimario, fontWeight: "700", fontSize: 12 }}>
            {layoutGeral ? (modalId === "trem" ? "Ramais" : linhasTeclado ? "Linhas" : "123") : "ABC"}
          </Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Fechar busca e recolher teclado"
          onPress={onFechar}
          hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
          style={{
            height: 36, paddingHorizontal: 10, borderRadius: 10, borderWidth: 1,
            borderColor: cores.borda, backgroundColor: cores.fundoCard,
            flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 4,
          }}
        >
          <ChevronDown size={16} color={cores.iconeSecundario} />
          <Text style={{ color: cores.textoPrimario, fontWeight: "700", fontSize: 12 }}>Fechar</Text>
        </Pressable>
      </View>

      {modalId === "onibus" && !mostrarRamais && (
        <View style={{ flexDirection: "row", gap: 5, marginBottom: 2 }}>
          {PREFIXOS.map((p) => (
            <Tecla key={p} label={p} a11y={`Inserir prefixo ${p}`} altura={40} aoTocar onPress={() => inserir(p)} />
          ))}
        </View>
      )}

      {mostrarLinhas && linhasTeclado ? (
        <View>
          {linhasTeclado.map((row, i) => (
            <View key={i} style={{ flexDirection: "row" }}>
              {row.map((linha) => (
                <Tecla key={linha.busca} label={linha.rotulo} a11y={`Pesquisar ${linha.rotulo}`}
                  accent={linha.cor} selected={value === linha.busca}
                  onPress={() => alterar(linha.busca)} />
              ))}
            </View>
          ))}
        </View>
      ) : mostrarRamais ? (
        <View>
          {RAMAIS.map((row, i) => (
            <View key={i} style={{ flexDirection: "row" }}>
              {row.map(([ramal, chave]) => (
                <Tecla key={ramal} label={ramal} a11y={`Pesquisar ramal ${ramal}`}
                  accent={CORES_RAMAIS_TREM[chave]} selected={value === ramal}
                  onPress={() => alterar(ramal)} />
              ))}
            </View>
          ))}
        </View>
      ) : layoutGeral ? (
        <View>
          {(simbolos ? LINHAS_SIMBOLOS : LINHAS_LETRAS).map((row, i) => (
            <View key={i} style={{ flexDirection: "row" }}>
              {!simbolos && i === 1 && <View style={{ flex: 0.5 }} />}
              {botoes(row)}
              {!simbolos && i === 1 && <View style={{ flex: 0.5 }} />}
            </View>
          ))}
          <View style={{ flexDirection: "row" }}>
            {linhaInferior.map((key) => {
              if (key === "Buscar") {
                return <Tecla key={key} a11y="Confirmar pesquisa" grow={1.5} destacada
                  icone={<Search size={20} color={cores.textoSobrePrimario} />} onPress={onConfirmar ?? onFechar} />;
              }
              const alternaLayout = key === "?123" || key === "ABC";
              return (
                <Tecla key={key}
                  label={key === "Espaço" ? "espaço" : key}
                  a11y={alternaLayout ? (key === "?123" ? "Números e símbolos" : "Voltar às letras") : key === "Espaço" ? "Inserir espaço" : `Digitar ${key}`}
                  grow={key === "Espaço" ? 4 : key === "," || key === "." ? 1 : 1.5}
                  suave={alternaLayout}
                  aoTocar={!alternaLayout}
                  onPress={() => {
                    if (key === "?123") setSimbolos(true);
                    else if (key === "ABC") setSimbolos(false);
                    else if (key === "Espaço") inserir(" ");
                    else digitar(key);
                  }} />
              );
            })}
          </View>
        </View>
      ) : (
        <View style={{ flexDirection: "row", alignItems: "stretch" }}>
          <View style={{ flex: 3 }}>
            {[["1", "2", "3"], ["4", "5", "6"], ["7", "8", "9"]].map((row, i) => (
              <View key={i} style={{ flexDirection: "row" }}>
                {row.map((key) => (
                  <Tecla key={key} label={key} a11y={`Digitar ${key}`} aoTocar onPress={() => digitar(key)} />
                ))}
              </View>
            ))}
            <View style={{ flexDirection: "row" }}>
              <Tecla label="0" a11y="Digitar 0" aoTocar onPress={() => digitar("0")} />
            </View>
          </View>
          <View style={{ flex: 1 }}>
            <Tecla a11y="Apagar último caractere" grow={0} suave
              icone={<Delete size={18} color={cores.iconeSecundario} />}
              onPressInExtra={iniciarBackspace} onPressOutExtra={pararBackspace}
              onPress={() => {
                if (backspaceTocou.current) { backspaceTocou.current = false; return; }
                apagar();
              }} />
            <Tecla label="Limpar" a11y="Limpar pesquisa" grow={0} suave
              onPress={() => { alterar(""); definirShift("shift"); }} />
            <Tecla a11y="Confirmar pesquisa" grow={0} destacada altura={106}
              icone={<Search size={22} color={cores.textoSobrePrimario} />} onPress={onFechar} />
          </View>
        </View>
      )}
    </View>
  );
}