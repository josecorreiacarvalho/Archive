import { ImageBackground, StyleSheet } from "react-native";
import FilesScreen from "./(tabs)/archive";

export default function PickerScreen() {
  return (
    <ImageBackground
      source={require("../assets/images/archive-arquivos.png")}
      style={styles.background}
      resizeMode="cover"
    >
      <FilesScreen />
    </ImageBackground>
  );
}

const styles = StyleSheet.create({
  background: {
    flex: 1,
  },
});