import React from "react";
import { Image, StyleSheet, View } from "react-native";

// Disco escuro fixo atras da logo: a seta branca some no fundo claro e o
// disco casa com o fundo escuro e com o video de abertura nos dois temas.
export default function StartupLogo() {
  return (
    <View style={styles.disco}>
      <Image
        source={require("../../../assets/images/iconeNovoSemFundo.png")}
        style={styles.logo}
        resizeMode="contain"
        accessibilityLabel="NoPonto"
      />
    </View>
  );
}

const styles = StyleSheet.create({
  disco: {
    width: "60%",
    maxWidth: 220,
    aspectRatio: 1,
    borderRadius: 999,
    backgroundColor: "#111315",
    alignItems: "center",
    justifyContent: "center",
  },
  logo: { width: "78%", height: "78%" },
});
