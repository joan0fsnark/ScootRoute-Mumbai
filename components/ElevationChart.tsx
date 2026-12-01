import React from 'react';
import { StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { LineChart } from 'react-native-chart-kit';

interface ElevationChartProps {
  elevations: number[];
  minElev?: number;
  maxElev?: number;
}

export const ElevationChart: React.FC<ElevationChartProps> = ({
  elevations,
  minElev,
  maxElev,
}) => {
  const { width } = useWindowDimensions();
  if (elevations.length === 0) return null;

  // Sample data points down to 10-15 intervals so the chart stays legible
  const step = Math.max(1, Math.floor(elevations.length / 12));
  const sampledData = elevations.filter((_, idx) => idx % step === 0 || idx === elevations.length - 1);

  return (
    <View style={styles.container}>
      <View style={styles.headerRow}>
        <Text style={styles.title}>Elevation Profile</Text>
        {minElev != null && maxElev != null && (
          <Text style={styles.rangeText}>{Math.round(minElev)}–{Math.round(maxElev)} m</Text>
        )}
      </View>
      <LineChart
        data={{
          labels: [],
          datasets: [{ data: sampledData }],
        }}
        width={width - 64}
        height={100}
        withDots={false}
        withInnerLines={false}
        withOuterLines={false}
        withVerticalLabels={false}
        chartConfig={{
          backgroundColor: '#ffffff',
          backgroundGradientFrom: '#ffffff',
          backgroundGradientTo: '#ffffff',
          decimalPlaces: 0,
          color: (opacity = 1) => `rgba(0, 122, 255, ${opacity})`,
          labelColor: (opacity = 1) => `rgba(100, 100, 100, ${opacity})`,
          propsForBackgroundLines: { strokeDasharray: '' },
        }}
        bezier
        style={styles.chart}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    marginTop: 8,
    paddingTop: 8,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: '#e0e0e0',
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  title: {
    fontSize: 13,
    fontWeight: '600',
    color: '#444',
  },
  rangeText: {
    fontSize: 12,
    color: '#777',
  },
  chart: {
    paddingRight: 0,
    paddingLeft: 0,
  },
});