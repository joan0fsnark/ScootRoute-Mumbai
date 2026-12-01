import { LatLng, RouteResult } from '@/services/routing';
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';

interface ScooterMapProps {
  currentLocation: LatLng | null;
  destination: LatLng | null;
  route: RouteResult | null;
  onMapPress: (coords: LatLng) => void;
}

export default function ScooterMap({ currentLocation, destination, route }: ScooterMapProps) {
  return (
    <View style={styles.container}>
      <Text style={styles.title}>Native Maps Unavailable on Web</Text>
      <Text style={styles.subtitle}>
        Run on iOS Simulator (`i`), Android Emulator (`a`), or Expo Go (`s`) for full navigation.
      </Text>
      <View style={styles.debugBox}>
        {currentLocation && (
          <Text style={styles.debugText}>Current: {currentLocation.latitude.toFixed(4)}, {currentLocation.longitude.toFixed(4)}</Text>
        )}
        {destination && (
          <Text style={styles.debugText}>Destination: {destination.latitude.toFixed(4)}, {destination.longitude.toFixed(4)}</Text>
        )}
        {route && (
          <Text style={styles.debugText}>Route calculated: {route.distanceMiles.toFixed(1)} miles</Text>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#e5e7eb',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  title: {
    fontSize: 18,
    fontWeight: '700',
    color: '#1f2937',
    marginBottom: 8,
  },
  subtitle: {
    fontSize: 14,
    color: '#4b5563',
    textAlign: 'center',
    maxWidth: 360,
    marginBottom: 16,
  },
  debugBox: {
    backgroundColor: '#ffffff',
    padding: 12,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#d1d5db',
  },
  debugText: {
    fontSize: 12,
    color: '#374151',
  },
});
