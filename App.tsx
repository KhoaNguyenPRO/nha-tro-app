// App.tsx

import React, { useCallback } from 'react';
import { Provider } from 'react-redux';
import { StatusBar } from 'expo-status-bar';
import Toast from 'react-native-toast-message';
import { LogBox, Platform, View } from 'react-native';
import {
  useFonts,
  BeVietnamPro_400Regular,
  BeVietnamPro_500Medium,
  BeVietnamPro_600SemiBold,
  BeVietnamPro_700Bold,
} from '@expo-google-fonts/be-vietnam-pro';
import * as SplashScreen from 'expo-splash-screen';

import { store } from './src/store';
import AppNavigator from './src/navigation/AppNavigator';
import { configureNotificationHandler } from './src/hooks/useNotification';

configureNotificationHandler();

SplashScreen.preventAutoHideAsync();

LogBox.ignoreLogs([
  'AsyncStorage has been extracted',
  'Setting a timer',
  'Non-serializable values',
  'VirtualizedLists should never be nested',
]);

export default function App() {
  const [fontsLoaded, fontError] = useFonts({
    BeVietnamPro_400Regular,
    BeVietnamPro_500Medium,
    BeVietnamPro_600SemiBold,
    BeVietnamPro_700Bold,
  });

  const onLayoutRootView = useCallback(async () => {
    if (fontsLoaded || fontError) {
      await SplashScreen.hideAsync();
    }
  }, [fontsLoaded, fontError]);

  if (!fontsLoaded && !fontError) return null;

  return (
    <Provider store={store}>
      <View style={{ flex: 1 }} onLayout={onLayoutRootView}>
        <StatusBar style="light" />
        <AppNavigator />
        <Toast
          topOffset={Platform.OS === 'ios' ? 56 : 40}
          visibilityTime={3000}
        />
      </View>
    </Provider>
  );
}
