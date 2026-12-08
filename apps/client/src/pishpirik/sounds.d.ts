// Sounds the app imports (`import card from '../../assets/sounds/card.wav'`): Metro turns each into
// an asset that expo-audio can play.
declare module '*.wav' {
  const source: number;
  export default source;
}
