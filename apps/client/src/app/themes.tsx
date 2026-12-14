import { Redirect } from 'expo-router';

/** The old designs preview: designs now live in the shop. Old links land there. */
export default function Themes() {
  return <Redirect href="/shop" />;
}
