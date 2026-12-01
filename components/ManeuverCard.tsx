import type { RouteResult } from '@/services/routing';
import { Button, Pressable, StyleSheet, Text, View } from 'react-native';

interface ManeuverCardProps {
  maneuver: RouteResult['maneuvers'][number];
  stepNumber: number;
  totalSteps: number;
  onPrevious: () => void;
  onNext: () => void;
  onClose: () => void;
}

export function ManeuverCard({
  maneuver,
  stepNumber,
  totalSteps,
  onPrevious,
  onNext,
  onClose,
}: ManeuverCardProps) {
  return (
    <View style={styles.card}>
      <View style={styles.header}>
        <Text style={styles.step}>Step {stepNumber} of {totalSteps}</Text>
        <Pressable accessibilityRole="button" accessibilityLabel="Close directions" hitSlop={8} onPress={onClose}>
          <Text style={styles.close}>×</Text>
        </Pressable>
      </View>
      <Text style={styles.instruction}>{maneuver.instruction}</Text>
      {maneuver.distanceMiles > 0 && (
        <Text style={styles.step}>{maneuver.distanceMiles.toFixed(2)} mi</Text>
      )}
      {totalSteps > 1 && (
        <View style={styles.controls}>
          <Button title="Previous" onPress={onPrevious} disabled={stepNumber === 1} />
          <Button title="Next" onPress={onNext} disabled={stepNumber === totalSteps} />
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: '#fff', borderRadius: 12, padding: 12 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  close: { color: '#005FCC', fontSize: 24, lineHeight: 26, minWidth: 28, textAlign: 'center' },
  step: { color: '#555', fontSize: 13 },
  instruction: { color: '#171717', fontSize: 17, fontWeight: '600', marginVertical: 4 },
  controls: { flexDirection: 'row', justifyContent: 'space-between' },
});
