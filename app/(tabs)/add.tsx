import { Redirect } from 'expo-router'

// Holds the + button's place in the tab bar: Expo Router needs a file for every tab.
// The button opens /application/new instead, so this only runs if something links to /add
const Add = () => <Redirect href="/" />

export default Add
