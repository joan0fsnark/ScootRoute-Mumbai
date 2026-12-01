import { LatLng, RouteResult } from '@/services/routing';
import React, { useEffect, useRef } from 'react';
import { StyleSheet } from 'react-native';
import MapView, { Marker, Polyline, PROVIDER_DEFAULT } from 'react-native-maps';

interface ScooterMapProps {
  currentLocation: LatLng | null;
  initialCenter: LatLng;
  customStart: LatLng | null;
  recenterTarget: LatLng | null;
  destination: LatLng | null;
  focusDestination?: boolean;
  route: RouteResult | null;
  onMapPress: (coords: LatLng) => void;
}

export default function ScooterMap({
  currentLocation,
  initialCenter,
  customStart,
  recenterTarget,
  destination,
  focusDestination,
  route,
  onMapPress,
}: ScooterMapProps) {
  const map = useRef<MapView>(null);

  useEffect(() => {
    if (customStart && !destination) {
      map.current?.animateToRegion({ ...customStart, latitudeDelta: 0.05, longitudeDelta: 0.05 });
    } else if ((focusDestination || customStart) && destination) {
      const origin = customStart ?? currentLocation;
      if (origin) {
        map.current?.fitToCoordinates([origin, destination], {
          edgePadding: { top: 95, right: 45, bottom: 300, left: 45 },
        });
      } else {
        map.current?.animateToRegion({ ...destination, latitudeDelta: 0.05, longitudeDelta: 0.05 });
      }
    }
  }, [currentLocation, customStart, destination, focusDestination]);

  useEffect(() => {
    if (recenterTarget) {
      map.current?.animateToRegion({ ...recenterTarget, latitudeDelta: 0.05, longitudeDelta: 0.05 });
    }
  }, [recenterTarget]);

  return (
    <MapView
      ref={map}
      provider={PROVIDER_DEFAULT}
      style={styles.map}
      initialRegion={{
        ...initialCenter,
        latitudeDelta: 0.05,
        longitudeDelta: 0.05,
      }}
      onPress={(e) => onMapPress(e.nativeEvent.coordinate)}
    >
      {currentLocation && <Marker coordinate={currentLocation} title="You Are Here" pinColor="blue" />}
      {customStart && <Marker coordinate={customStart} title="Start" pinColor="green" />}
      {destination && <Marker coordinate={destination} title="Destination" pinColor="red" />}
      {route && (
        <Polyline
          coordinates={route.coordinates}
          strokeWidth={5}
          strokeColor="#007AFF"
        />
      )}
    </MapView>
  );
}

const styles = StyleSheet.create({
  map: { flex: 1 },
});
