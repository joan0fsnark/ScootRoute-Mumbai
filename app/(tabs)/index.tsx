import ScooterMap from '@/components/ScooterMap';
import { ElevationChart } from '@/components/ElevationChart';
import { ManeuverCard } from '@/components/ManeuverCard';
import { NavigationVoice } from '@/components/NavigationVoice';
import { placeSearch, type PlaceSuggestion } from '@/services/place-search';
import { fetchScooterRoute, LatLng, RouteResult } from '@/services/routing';
import Ionicons from '@expo/vector-icons/Ionicons';
import * as Location from 'expo-location';
import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Keyboard, Linking, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

type AddressField = 'start' | 'destination';

const DEFAULT_MAP_CENTER = { latitude: 37.7749, longitude: -122.4194 };

type PanelState = 'expanded' | 'minimized' | 'closed';

export default function HomeScreen() {
  const insets = useSafeAreaInsets();
  const [currentLocation, setCurrentLocation] = useState<LatLng | null>(null);
  const [customStart, setCustomStart] = useState<LatLng | null>(null);
  const [startAddress, setStartAddress] = useState('');
  const [selectedStartAddress, setSelectedStartAddress] = useState('');
  const [recenterTarget, setRecenterTarget] = useState<LatLng | null>(null);
  const [locating, setLocating] = useState(false);
  const locationPending = useRef(false);
  const [destination, setDestination] = useState<LatLng | null>(null);
  const [route, setRoute] = useState<RouteResult | null>(null);
  const [loading, setLoading] = useState<boolean>(false);
  const [currentStep, setCurrentStep] = useState<number>(0);
  const [directionsHidden, setDirectionsHidden] = useState(false);

  const [panel, setPanel] = useState<PanelState>('expanded');
  const [address, setAddress] = useState('');
  const [selectedAddress, setSelectedAddress] = useState('');
  const [searchError, setSearchError] = useState<{ field: AddressField; message: string } | null>(null);
  const [searching, setSearching] = useState<AddressField | null>(null);
  const searchRequest = useRef(0);
  const [activeField, setActiveField] = useState<AddressField | null>(null);
  const [suggestions, setSuggestions] = useState<PlaceSuggestion[]>([]);
  const suggestionQuery = activeField === 'start' ? startAddress.trim() : address.trim();

  const [maxSpeedMph, setMaxSpeedMph] = useState<number>(30);
  const [avoidHills, setAvoidHills] = useState<boolean>(true);

  const locate = React.useCallback(async (interactive: boolean) => {
    if (locationPending.current) return null;
    locationPending.current = true;
    setLocating(true);
    try {
      let permission = await Location.getForegroundPermissionsAsync();
      if ((interactive || Platform.OS !== 'ios') && !permission.granted && permission.canAskAgain) {
        permission = await Location.requestForegroundPermissionsAsync();
      }
      if (!permission.granted) {
        setCurrentLocation(null);
        if (interactive) {
          Alert.alert(
            'Location access needed',
            'Allow location access to center the map on you. You can also enter a starting address.',
            permission.canAskAgain
              ? [{ text: 'OK' }]
              : [
                  { text: 'Cancel', style: 'cancel' },
                  { text: 'Open Settings', onPress: () => { void Linking.openSettings(); } },
                ],
          );
        }
        return null;
      }
      if (!(await Location.hasServicesEnabledAsync())) {
        setCurrentLocation(null);
        if (interactive) Alert.alert('Location Services are off', 'Turn on Location Services in Settings or enter a starting address.');
        return null;
      }
      const { coords } = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });
      const point = { latitude: coords.latitude, longitude: coords.longitude };
      setCurrentLocation(point);
      setRecenterTarget(point);
      return point;
    } catch {
      setCurrentLocation(null);
      if (interactive) Alert.alert('Location unavailable', 'Try again or enter a starting address.');
      return null;
    } finally {
      locationPending.current = false;
      setLocating(false);
    }
  }, []);

  useEffect(() => { void locate(false); }, [locate]);

  const searchCenter = currentLocation ?? DEFAULT_MAP_CENTER;
  useEffect(() => {
    const search = placeSearch;
    if (!search || !activeField || suggestionQuery.length < 3) return;
    let active = true;
    const timer = setTimeout(() => {
      void search.suggest(suggestionQuery, searchCenter.latitude, searchCenter.longitude)
        .then((matches) => { if (active) setSuggestions(matches); })
        .catch(() => { if (active) setSuggestions([]); });
    }, 250);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [activeField, searchCenter, suggestionQuery]);

  const closeSuggestions = () => {
    setActiveField(null);
    setSuggestions([]);
  };

  const origin = customStart ?? currentLocation;
  const busy = loading || searching !== null;
  const maneuver = route?.maneuvers[currentStep];

  const selectDestination = (coordinate: LatLng, label: string) => {
    setDestination(coordinate);
    setSelectedAddress(label);
    setRoute(null);
    setCurrentStep(0);
    setPanel('expanded');
  };

  const handleMapPress = (coordinate: LatLng) => {
    if (busy) return;
    Keyboard.dismiss();
    closeSuggestions();
    setAddress('');
    setSearchError(null);
    selectDestination(coordinate, '');
  };

  const handleAddressSearch = async (field: AddressField, suggestion?: PlaceSuggestion, contactAddress?: string) => {
    const query = contactAddress ?? (field === 'start' ? startAddress : address).trim();
    if ((!query && !suggestion) || busy) return;
    const label = suggestion ? [suggestion.title, suggestion.subtitle].filter(Boolean).join(', ') : query;
    closeSuggestions();
    if (contactAddress || suggestion) {
      if (field === 'start') setStartAddress(label);
      else setAddress(label);
    }

    const request = ++searchRequest.current;
    setSearchError(null);
    setSearching(field);
    Keyboard.dismiss();
    try {
      const match = suggestion && placeSearch
        ? await placeSearch.resolve(suggestion.id)
        : (await Location.geocodeAsync(query))[0];
      if (request !== searchRequest.current) return;
      if (match) {
        const point = { latitude: match.latitude, longitude: match.longitude };
        if (field === 'start') {
          setCustomStart(point);
          setSelectedStartAddress(label);
          setRoute(null);
          setCurrentStep(0);
        } else {
          selectDestination(point, label);
        }
      } else {
        setSearchError({ field, message: 'Address not found. Try adding a city or ZIP code.' });
      }
    } catch {
      if (request === searchRequest.current) {
        setSearchError({
          field,
          message: Platform.OS === 'android'
            ? 'Address search is unavailable. Check location access and try again.'
            : 'Address search is unavailable. Try again.',
        });
      }
    } finally {
      if (request === searchRequest.current) setSearching(null);
    }
  };

  const pickContactAddress = async (field: AddressField) => {
    Keyboard.dismiss();
    closeSuggestions();
    const request = ++searchRequest.current;
    try {
      const contactAddress = await placeSearch?.pickContactAddress();
      if (contactAddress && request === searchRequest.current) {
        await handleAddressSearch(field, undefined, contactAddress);
      }
    } catch {
      if (request === searchRequest.current) {
        setSearchError({ field, message: 'Contacts could not be opened.' });
      }
    }
  };

  const dismissPanel = (next: PanelState) => {
    closeSuggestions();
    Keyboard.dismiss();
    searchRequest.current += 1;
    setSearching(null);
    setPanel(next);
  };

  const handleCalculateRoute = async () => {
    if (!origin || !destination || busy || (!customStart && locating)) return;
    setLoading(true);
    try {
      const result = await fetchScooterRoute(origin, destination, {
        maxSpeedMph,
        avoidHills,
        avoidHighways: true,
      });
      setRoute(result);
      setCurrentStep(0);
      setDirectionsHidden(false);
    } catch (err: any) {
      Alert.alert('Routing Error', err.response?.data?.error || err.message || 'Failed to calculate route.');
    } finally {
      setLoading(false);
    }
  };

  const useCurrentStart = async () => {
    Keyboard.dismiss();
    closeSuggestions();
    if (!(await locate(true))) return;
    setCustomStart(null);
    setStartAddress('');
    setSelectedStartAddress('');
    setSearchError(null);
    setRoute(null);
    setCurrentStep(0);
  };

  const canCalculate = !!origin && !!destination && !busy && (!!customStart || !locating);

  return (
    <KeyboardAvoidingView style={styles.container} behavior={Platform.OS === 'ios' ? 'height' : undefined}>
      <ScooterMap
        currentLocation={currentLocation}
        initialCenter={DEFAULT_MAP_CENTER}
        customStart={customStart}
        recenterTarget={recenterTarget}
        destination={destination}
        focusDestination={!!selectedAddress}
        route={route}
        onMapPress={handleMapPress}
      />

      {Platform.OS !== 'web' && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Center map on current location"
          accessibilityState={{ disabled: locating || busy, busy: locating }}
          disabled={locating || busy}
          onPress={() => { Keyboard.dismiss(); void locate(true); }}
          style={[styles.locationButton, { top: insets.top + 4 }]}
        >
          {locating ? <ActivityIndicator size="small" color="#005FCC" /> :
            <Ionicons name="locate" size={22} color="#005FCC" />}
        </Pressable>
      )}

      {maneuver && route && !directionsHidden && (
        <View style={[styles.topManeuverPanel, { top: insets.top + 48 }]}>
          <ManeuverCard
            maneuver={maneuver}
            stepNumber={currentStep + 1}
            totalSteps={route.maneuvers.length}
            onPrevious={() => setCurrentStep((step) => Math.max(0, step - 1))}
            onNext={() => setCurrentStep((step) => Math.min(route.maneuvers.length - 1, step + 1))}
            onClose={() => setDirectionsHidden(true)}
          />
        </View>
      )}

      {maneuver && directionsHidden && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Show directions"
          onPress={() => setDirectionsHidden(false)}
          style={[styles.showDirections, { top: insets.top + 4 }]}
        >
          <Text style={styles.actionText}>Directions</Text>
        </Pressable>
      )}

      <NavigationVoice instruction={maneuver?.instruction} top={insets.top + 4} />

      {panel === 'closed' ? (
        <Pressable style={styles.openPanel} onPress={() => setPanel('expanded')} accessibilityRole="button">
          <Text style={styles.actionText}>Destination</Text>
        </Pressable>
      ) : (
        <View style={styles.floatingPanel}>
          <View style={styles.panelHeader}>
            <Text style={styles.panelTitle} numberOfLines={1}>
              {panel === 'minimized' && selectedAddress ? selectedAddress : 'Destination'}
            </Text>
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ expanded: panel === 'expanded' }}
              hitSlop={6}
              onPress={() => panel === 'expanded' ? dismissPanel('minimized') : setPanel('expanded')}
            >
              <Text style={styles.actionText}>{panel === 'expanded' ? 'Minimize' : 'Expand'}</Text>
            </Pressable>
            <Pressable accessibilityRole="button" hitSlop={6} onPress={() => dismissPanel('closed')}>
              <Text style={styles.actionText}>Close</Text>
            </Pressable>
          </View>
          {panel === 'expanded' && (
            <ScrollView keyboardShouldPersistTaps="handled" style={styles.panelBody}>
              {Platform.OS !== 'web' && (
                <>
                  <View style={styles.addressHeading}>
                    <Text style={styles.fieldLabel}>Start</Text>
                    <Pressable accessibilityRole="button" disabled={locating || busy} onPress={useCurrentStart}>
                      <Text style={styles.actionText}>{locating ? 'Finding location…' : 'Use current location'}</Text>
                    </Pressable>
                  </View>
                  {(['start', 'destination'] as const).map((field) => {
                    const isStart = field === 'start';
                    const value = isStart ? startAddress : address;
                    const canFind = !!value.trim() && !busy;
                    const selected = isStart ? selectedStartAddress : selectedAddress;
                    return (
                      <View key={field}>
                        <View style={styles.addressRow}>
                          <TextInput
                            accessibilityLabel={isStart ? 'Starting address' : 'Destination address'}
                            textContentType={Platform.OS === 'ios' ? 'none' : undefined}
                            autoComplete={Platform.OS === 'android' ? 'off' : undefined}
                            contextMenuHidden={Platform.OS === 'ios'}
                            onFocus={() => {
                              setSuggestions([]);
                              setActiveField(field);
                            }}
                            onBlur={() => setActiveField((active) => active === field ? null : active)}
                            placeholder={isStart && currentLocation ? 'Current location' : 'Street address, city or ZIP'}
                            placeholderTextColor="#666"
                            style={styles.addressInput}
                            value={value}
                            editable={!busy}
                            onChangeText={(draft) => {
                              if (isStart) setStartAddress(draft);
                              else setAddress(draft);
                              setSearchError(null);
                              setSuggestions([]);
                              setActiveField(field);
                            }}
                            returnKeyType="search"
                            onSubmitEditing={() => handleAddressSearch(field)}
                          />
                          <Pressable
                            accessibilityRole="button"
                            accessibilityLabel={isStart ? 'Find starting address' : 'Find address'}
                            disabled={!canFind}
                            onPress={() => handleAddressSearch(field)}
                            style={[styles.searchButton, !canFind && styles.buttonDisabled]}
                          >
                            {searching === field ? <ActivityIndicator color="#fff" /> : <Text style={styles.searchText}>Find</Text>}
                          </Pressable>
                          {placeSearch && (
                            <Pressable
                              accessibilityRole="button"
                              accessibilityLabel={isStart ? 'Choose starting address from contacts' : 'Choose destination address from contacts'}
                              disabled={busy}
                              onPress={() => void pickContactAddress(field)}
                              style={styles.contactButton}
                            >
                              <Ionicons name="person-circle-outline" size={24} color="#005FCC" />
                            </Pressable>
                          )}
                        </View>
                        {activeField === field && suggestions.map((suggestion) => (
                          <Pressable
                            key={suggestion.id}
                            accessibilityRole="button"
                            onPress={() => void handleAddressSearch(field, suggestion)}
                            style={styles.suggestion}
                          >
                            <Text style={styles.suggestionTitle}>{suggestion.title}</Text>
                            {!!suggestion.subtitle && <Text style={styles.suggestionSubtitle}>{suggestion.subtitle}</Text>}
                          </Pressable>
                        ))}
                        {searchError?.field === field && (
                          <Text accessibilityRole="alert" style={styles.searchError}>{searchError.message}</Text>
                        )}
                        {!!selected && <Text numberOfLines={1} style={styles.selectedAddress}>{selected}</Text>}
                        {isStart && <Text style={styles.fieldLabel}>Destination</Text>}
                      </View>
                    );
                  })}
                </>
              )}
              <View style={styles.filterRow}>
                <TouchableOpacity
                  style={[styles.chip, maxSpeedMph === 30 && styles.chipActive]}
                  disabled={busy}
                  onPress={() => {
                    setMaxSpeedMph(30);
                    setRoute(null);
                  }}
                >
                  <Text style={[styles.chipText, maxSpeedMph === 30 && styles.chipTextActive]}>30 mph Cap</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.chip, maxSpeedMph === 45 && styles.chipActive]}
                  disabled={busy}
                  onPress={() => {
                    setMaxSpeedMph(45);
                    setRoute(null);
                  }}
                >
                  <Text style={[styles.chipText, maxSpeedMph === 45 && styles.chipTextActive]}>45 mph Cap</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.chip, avoidHills && styles.chipActive]}
                  disabled={busy}
                  onPress={() => {
                    setAvoidHills(!avoidHills);
                    setRoute(null);
                  }}
                >
                  <Text style={[styles.chipText, avoidHills && styles.chipTextActive]}>
                    {avoidHills ? '✓ Avoid Hills' : 'Allow Hills'}
                  </Text>
                </TouchableOpacity>
              </View>

              {route && (
                <View style={styles.summaryContainer}>
                  <Text style={styles.summaryText}>
                    {route.distanceMiles.toFixed(1)} mi • {Math.round(route.durationSeconds / 60)} mins
                  </Text>
                  {route.elevationProfile && route.elevationProfile.length > 0 && (
                    <ElevationChart
                      elevations={route.elevationProfile}
                      minElev={route.minElevation}
                      maxElev={route.maxElevation}
                    />
                  )}
                </View>
              )}

              <TouchableOpacity
                style={[styles.button, !canCalculate && styles.buttonDisabled]}
                onPress={handleCalculateRoute}
                disabled={!canCalculate}
              >
                {loading ? (
                  <ActivityIndicator color="#fff" />
                ) : (
                  <Text style={styles.buttonText}>
                    {!origin ? 'Set a starting point' : destination ? 'Calculate Route' : 'Tap Map to Set Destination'}
                  </Text>
                )}
              </TouchableOpacity>
            </ScrollView>
          )}
        </View>
      )}
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  locationButton: {
    position: 'absolute',
    right: 105,
    width: 40,
    height: 40,
    borderRadius: 8,
    backgroundColor: '#fff',
    alignItems: 'center',
    justifyContent: 'center',
  },
  addressHeading: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  fieldLabel: { color: '#333', fontSize: 13, fontWeight: '600', marginBottom: 4 },
  topManeuverPanel: {
    position: 'absolute',
    left: 16,
    right: 16,
  },
  showDirections: {
    position: 'absolute',
    left: 16,
    backgroundColor: '#fff',
    padding: 8,
    borderRadius: 8,
  },
  floatingPanel: {
    position: 'absolute',
    bottom: 30,
    maxHeight: '85%',
    left: 16,
    right: 16,
    backgroundColor: '#ffffff',
    borderRadius: 16,
    padding: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.15,
    shadowRadius: 10,
    elevation: 5,
  },
  panelHeader: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  panelTitle: { flex: 1, color: '#222', fontSize: 16, fontWeight: '700' },
  actionText: { color: '#005FCC', fontSize: 14, fontWeight: '600' },
  openPanel: {
    position: 'absolute',
    left: 16,
    bottom: 30,
    padding: 12,
    borderRadius: 12,
    backgroundColor: '#fff',
    elevation: 5,
    boxShadow: '0 2px 8px #0002',
  },
  panelBody: { marginTop: 12 },
  addressRow: { flexDirection: 'row', gap: 8, marginBottom: 8 },
  addressInput: {
    flex: 1,
    minWidth: 0,
    minHeight: 40,
    paddingHorizontal: 10,
    borderRadius: 8,
    color: '#222',
    backgroundColor: '#F0F0F0',
  },
  searchButton: {
    minWidth: 56,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#007AFF',
    borderRadius: 8,
  },
  contactButton: { minWidth: 40, alignItems: 'center', justifyContent: 'center' },
  suggestion: { paddingVertical: 8, paddingHorizontal: 10, borderBottomWidth: StyleSheet.hairlineWidth, borderColor: '#CCC' },
  suggestionTitle: { color: '#222', fontWeight: '600' },
  suggestionSubtitle: { color: '#555', fontSize: 12 },
  searchText: { color: '#fff', fontWeight: '600' },
  searchError: { color: '#A32424', marginBottom: 8 },
  selectedAddress: { color: '#333', marginBottom: 8 },
  filterRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  chip: {
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: 20,
    backgroundColor: '#F0F0F0',
  },
  chipActive: {
    backgroundColor: '#007AFF',
  },
  chipText: {
    fontSize: 12,
    color: '#333',
    fontWeight: '500',
  },
  chipTextActive: {
    color: '#ffffff',
  },
  summaryContainer: {
    marginBottom: 10,
  },
  summaryText: {
    fontSize: 15,
    fontWeight: '700',
    color: '#222',
    textAlign: 'center',
    marginBottom: 4,
  },
  button: {
    backgroundColor: '#007AFF',
    paddingVertical: 14,
    borderRadius: 12,
    alignItems: 'center',
  },
  buttonDisabled: {
    backgroundColor: '#A0C4FD',
  },
  buttonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: 'bold',
  },
});
