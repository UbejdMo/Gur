// Pictures the app imports (`import logo from '../../assets/logo.png'`): Metro turns each into an
// image source for <Image>.
declare module '*.png' {
  import type { ImageSourcePropType } from 'react-native';
  const source: ImageSourcePropType;
  export default source;
}
