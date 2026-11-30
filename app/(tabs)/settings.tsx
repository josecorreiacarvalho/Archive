import Ionicons from "@expo/vector-icons/Ionicons";
import { useEffect, useState } from "react";
import {
  Alert,
  Image,
  ScrollView,
  StyleSheet,
  Pressable,
  Text,
  View,
} from "react-native";
import {
  definirNotificacoesAtivas,
  notificacoesAtivas,
  sincronizarLembretes,
  obterConfiguracaoReforco,
  definirReforcoAtivo,
  definirIntervaloReforco,
  type IntervaloReforco,
} from "../../notificacoes";

export default function SettingsScreen() {
  const [ativas, setAtivas] = useState(true);
  const [ocupado, setOcupado] = useState(false);
  const [reforco, setReforco] = useState(false);
  const [intervalo, setIntervalo] =
    useState<IntervaloReforco>(15);

  useEffect(() => {
    (async () => {
      try {
        const valor = await notificacoesAtivas();
        const configuracao = await obterConfiguracaoReforco();

        setAtivas(valor);
        setReforco(configuracao.ativo);
        setIntervalo(configuracao.intervalo);

        if (valor) await sincronizarLembretes();
      } catch {
        Alert.alert(
          "Notificações",
          "Não foi possível verificar os lembretes.",
        );
      }
    })();
  }, []);

  async function alternarNotificacoes(valor: boolean) {
    setOcupado(true);

    try {
      const autorizado =
        await definirNotificacoesAtivas(valor);

      setAtivas(valor);

      if (valor && !autorizado) {
        Alert.alert(
          "Permissão necessária",
          "Autorize as notificações do MedHora nas configurações do Android.",
        );
      }
    } catch {
      Alert.alert(
        "Erro",
        "Não foi possível atualizar os lembretes.",
      );
    } finally {
      setOcupado(false);
    }
  }

  async function alternarReforco(valor: boolean) {
    setOcupado(true);

    try {
      await definirReforcoAtivo(valor);
      setReforco(valor);
    } catch {
      Alert.alert(
        "Erro",
        "Não foi possível atualizar o reforço.",
      );
    } finally {
      setOcupado(false);
    }
  }

  async function alterarIntervalo(
    valor: IntervaloReforco,
  ) {
    setOcupado(true);

    try {
      await definirIntervaloReforco(valor);
      setIntervalo(valor);
    } catch {
      Alert.alert(
        "Erro",
        "Não foi possível alterar o intervalo.",
      );
    } finally {
      setOcupado(false);
    }
  }

  function renderInterruptor(
    ligado: boolean,
    acao: () => void,
    desabilitado: boolean,
    rotulo: string,
  ) {
    return (
      <Pressable
        onPress={acao}
        disabled={desabilitado}
        accessibilityRole="switch"
        accessibilityLabel={rotulo}
        accessibilityState={{
          checked: ligado,
          disabled: desabilitado,
        }}
        style={[
          styles.interruptor,
          {
            backgroundColor: ligado
              ? "#166534"
              : "#7F1D1D",
            borderColor: ligado
              ? "#4ADE80"
              : "#F87171",
            opacity: desabilitado ? 0.5 : 1,
          },
        ]}
      >
        <View
          style={[
            styles.interruptorCirculo,
            {
              alignSelf: ligado
                ? "flex-end"
                : "flex-start",
            },
          ]}
        >
          <Ionicons
            name={ligado ? "checkmark" : "close"}
            size={20}
            color={ligado ? "#166534" : "#991B1B"}
          />
        </View>
      </Pressable>
    );
  }

  function renderEstado(ligado: boolean) {
    return (
      <View style={styles.linhaEstado}>
        <View
          style={[
            styles.pontoEstado,
            {
              backgroundColor: ligado
                ? "#22C55E"
                : "#F87171",
            },
          ]}
        />

        <Text
          style={[
            styles.textoEstado,
            {
              color: ligado ? "#86EFAC" : "#FCA5A5",
            },
          ]}
        >
          {ligado ? "Ligado" : "Desligado"}
        </Text>
      </View>
    );
  }

  const reforcoLigado = ativas && reforco;

  return (
    <View style={styles.container}>
      <View style={styles.topo}>
        <Text style={styles.titulo}>⚙️ Ajustes</Text>

        <Text style={styles.subtitulo}>
          Informações sobre o MedHora
        </Text>
      </View>

<View style={[styles.conteudo, styles.conteudoInterno]}>
        {/* Card 1: notificações principais */}

        <View style={styles.cartaoNotificacoes}>
          <View style={styles.linhaNotificacoes}>
            <View style={styles.textoNotificacoes}>
              <Text style={styles.tituloNotificacoes}>
                🔔 Lembretes de medicamentos
              </Text>

              <Text style={styles.descricaoNotificacoes}>
                Ativar avisos nos horários cadastrados
              </Text>

              {renderEstado(ativas)}
            </View>

            {renderInterruptor(
              ativas,
              () => alternarNotificacoes(!ativas),
              ocupado,
              "Ativar ou desativar notificações",
            )}
          </View>
        </View>

        {/* Card 2: reforço de notificações */}

        <View style={styles.cartaoNotificacoes}>
          <View style={styles.linhaNotificacoes}>
            <View style={styles.textoNotificacoes}>
              <Text style={styles.tituloNotificacoes}>
                🔔 Reforço de notificações
              </Text>

              <Text style={styles.descricaoNotificacoes}>
                Avisar até marcar como tomado
              </Text>

              {renderEstado(reforcoLigado)}
            </View>

            {renderInterruptor(
              reforcoLigado,
              () => alternarReforco(!reforco),
              ocupado || !ativas,
              "Ativar ou desativar reforço",
            )}
          </View>

          <View style={styles.separador} />

          <Text style={styles.tituloIntervalo}>
            Repetir lembrete a cada:
          </Text>

          <View style={styles.linhaIntervalos}>
            {([15, 30, 60] as IntervaloReforco[]).map(
              (minutos) => {
                const selecionado =
                  intervalo === minutos;

                return (
                  <Pressable
                    key={minutos}
                    disabled={!reforcoLigado || ocupado}
                    onPress={() =>
                      alterarIntervalo(minutos)
                    }
                    accessibilityRole="button"
                    accessibilityState={{
                      selected: selecionado,
                      disabled:
                        !reforcoLigado || ocupado,
                    }}
                    style={[
                      styles.botaoIntervalo,
                      selecionado &&
                        styles.botaoIntervaloAtivo,
                      !reforcoLigado &&
                        styles.botaoDesativado,
                    ]}
                  >
                    <Text style={styles.textoIntervalo}>
                      {minutos} min
                    </Text>
                  </Pressable>
                );
              },
            )}
          </View>

        </View>

        {/* Card 3: informações compactas */}

        <View style={styles.cartao}>
          <View style={styles.iconeFundo}>
            <Ionicons
              name="medical-outline"
              size={30}
              color="#93C5FD"
            />
          </View>

          <View style={styles.dadosApp}>
            <Text style={styles.nomeApp}>MedHora</Text>

            <Text style={styles.descricao}>
              Seu companheiro para lembrar dos medicamentos
            </Text>

            <View style={styles.versaoFundo}>
              <Text style={styles.versao}>
                Versão 2.1
              </Text>
            </View>
          </View>
        </View>

        {/* Card 4: desenvolvimento */}

        <View style={styles.cartaoDesenvolvimento}>
          <View style={styles.dadosDesenvolvedor}>
            <Text style={styles.secao}>
              Desenvolvido por
            </Text>

            <Text style={styles.creditos}>
              José C Carvalho
            </Text>

            <Image
              source={require("../../assets/images/rubrica-dark.png")}
              style={styles.rubrica}
              resizeMode="contain"
            />
          </View>

          <Image
            source={require("../../assets/images/foto-jose.png")}
            style={styles.foto}
            resizeMode="cover"
          />
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "transparent",
  },

  topo: {
    paddingTop: 50,
    paddingHorizontal: 20,
    paddingBottom: 0,
  },

  titulo: {
    fontFamily: "Poppins_700Bold",
    fontSize: 28,
    color: "#1F2937",
    textAlign: "center",
  },

  subtitulo: {
    fontFamily: "Poppins_400Regular",
    color: "#1F2937",
    fontSize: 15,
    textAlign: "center",
    marginTop: 8,
  },

conteudo: {
  flex: 1,
  marginBottom: 1
},

  conteudoInterno: {
    paddingHorizontal: 10,
    paddingTop: 12,
    paddingBottom: 90,
  },

  cartaoNotificacoes: {
    backgroundColor: "rgba(31, 41, 55, 0.70)",
    borderWidth: 1,
    borderColor: "#BBF7D0",
    borderRadius: 18,
    padding: 16,
    marginBottom: 12,
  },

  linhaNotificacoes: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },

  textoNotificacoes: {
    flex: 1,
  },

  tituloNotificacoes: {
    fontFamily: "Poppins_600SemiBold",
    color: "#FFFFFF",
    fontSize: 16,
  },

  descricaoNotificacoes: {
    fontFamily: "Poppins_400Regular",
    color: "#CBD5E1",
    fontSize: 13,
    marginTop: 5,
    lineHeight: 19,
  },

  linhaEstado: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
    marginTop: 8,
  },

  pontoEstado: {
    width: 9,
    height: 9,
    borderRadius: 5,
  },

  textoEstado: {
    fontFamily: "Poppins_600SemiBold",
    fontSize: 13,
  },

  interruptor: {
    width: 66,
    height: 34,
    borderRadius: 20,
    borderWidth: 1,
    padding: 3,
    justifyContent: "center",
  },

  interruptorCirculo: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center",
    elevation: 3,
  },

  separador: {
    height: 1,
    backgroundColor: "#64748B",
    marginVertical: 1,
  },

tituloIntervalo: {
  fontFamily: "Poppins_500Medium",
  color: "#FFFFFF",
  fontSize: 12,
  marginBottom: 5,
},

  linhaIntervalos: {
    flexDirection: "row",
    gap: 8,
  },

botaoIntervalo: {
  flex: 1,
  backgroundColor: "rgba(17, 24, 39, 0.45)",
  borderWidth: 1,
  borderColor: "#64748B",
  borderRadius: 10,
  paddingVertical: 7,
  alignItems: "center",
},

  botaoIntervaloAtivo: {
    backgroundColor: "rgba(37, 99, 235, 0.85)",
    borderColor: "#93C5FD",
  },

  botaoDesativado: {
    opacity: 0.4,
  },

  textoIntervalo: {
    fontFamily: "Poppins_600SemiBold",
    color: "#FFFFFF",
    fontSize: 14,
  },

  descricaoReforco: {
    fontFamily: "Poppins_400Regular",
    color: "#CBD5E1",
    fontSize: 12,
    lineHeight: 18,
    marginTop: 10,
  },

  cartao: {
    backgroundColor: "rgba(31, 41, 55, 0.70)",
    borderWidth: 1,
    borderColor: "#BBF7D0",
    borderRadius: 18,
    padding: 12,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    marginBottom: 12,
  },

  iconeFundo: {
    backgroundColor: "rgba(30, 58, 138, 0.70)",
    width: 54,
    height: 54,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
  },

  dadosApp: {
    flex: 1,
  },

  nomeApp: {
    fontFamily: "Poppins_700Bold",
    color: "#FFFFFF",
    fontSize: 20,
  },

  descricao: {
    fontFamily: "Poppins_400Regular",
    color: "#CBD5E1",
    fontSize: 12,
    lineHeight: 18,
    marginTop: 2,
  },

  versaoFundo: {
    backgroundColor: "rgba(17, 24, 39, 0.45)",
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: 12,
    marginTop: 5,
    alignSelf: "flex-start",
  },

  versao: {
    fontFamily: "Poppins_600SemiBold",
    color: "#D1D5DB",
    fontSize: 11,
  },

  cartaoDesenvolvimento: {
    backgroundColor: "rgba(31, 41, 55, 0.70)",
    borderWidth: 1,
    borderColor: "#BBF7D0",
    borderRadius: 18,
    padding: 12,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
  },

  dadosDesenvolvedor: {
    flex: 1,
    alignItems: "flex-start",
  },

  secao: {
    fontFamily: "Poppins_400Regular",
    color: "#CBD5E1",
    fontSize: 12,
    marginBottom: 8,
  },

  foto: {
    width: 90,
    height: 120,
    borderRadius: 15,
    borderWidth: 1,
    borderColor: "#BBF7D0",
  },

  creditos: {
    fontFamily: "Poppins_600SemiBold",
    color: "#FFFFFF",
    fontSize: 16,
    textAlign: "center",
  },

  rubrica: {
    width: 90,
    height: 70,
    marginTop: 7,
    alignSelf: "center",
  },
});