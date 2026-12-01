import { useEffect, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import type { Voice } from 'expo-speech';

export function NavigationVoice({ instruction, top }: { instruction?: string; top: number }) {
  const [open, setOpen] = useState(false);
  const [enabled, setEnabled] = useState(false);
  const [voiceId, setVoiceId] = useState<string>();
  const [voices, setVoices] = useState<Voice[]>([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!open) return;
    let active = true;
    setLoading(true);
    setError('');

    import('expo-speech')
      .then((speech) => speech.getAvailableVoicesAsync())
      .then((available) => {
        if (active) setVoices(available);
      })
      .catch(() => {
        if (active) setError('Device voices are unavailable.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => { active = false; };
  }, [open]);

  useEffect(() => {
    if (!enabled || !instruction) return;
    let active = true;

    import('expo-speech')
      .then(async (speech) => {
        if (!active) return;
        await speech.stop();
        if (active) speech.speak(instruction, {
          voice: voiceId,
          onError: () => { if (active) setError('Could not play this instruction.'); },
        });
      })
      .catch(() => { if (active) setError('Voice guidance is unavailable.'); });

    return () => {
      active = false;
      void import('expo-speech').then((speech) => speech.stop()).catch(() => {});
    };
  }, [enabled, instruction, voiceId]);

  const preview = async () => {
    try {
      setError('');
      const speech = await import('expo-speech');
      await speech.stop();
      speech.speak(instruction ?? 'Voice guidance is ready.', {
        voice: voiceId,
        onError: () => setError('Could not play this voice.'),
      });
    } catch {
      setError('Voice guidance is unavailable.');
    }
  };

  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Voice settings"
        onPress={() => setOpen(true)}
        style={[styles.trigger, { top }]}
      >
        <Text style={styles.action}>{enabled ? 'Voice on' : 'Voice off'}</Text>
      </Pressable>
      <Modal visible={open} animationType="slide" transparent onRequestClose={() => setOpen(false)}>
        <View style={styles.overlay}>
          <View style={styles.sheet} accessibilityViewIsModal>
            <View style={styles.row}>
              <Text style={styles.title}>Voice guidance</Text>
              <Pressable accessibilityRole="button" hitSlop={8} onPress={() => setOpen(false)}>
                <Text style={styles.action}>Done</Text>
              </Pressable>
            </View>
            <View style={styles.row}>
              <Text style={styles.label}>Speak route instructions</Text>
              <Switch accessibilityLabel="Speak route instructions" value={enabled} onValueChange={setEnabled} />
            </View>
            <Pressable style={styles.preview} accessibilityRole="button" onPress={preview}>
              <Text style={styles.action}>Preview voice</Text>
            </Pressable>
            {!!error && <Text accessibilityRole="alert" style={styles.detail}>{error}</Text>}
            {loading && <Text style={styles.detail}>Loading voices…</Text>}
            <ScrollView keyboardShouldPersistTaps="handled" style={styles.list}>
              <Pressable
                accessibilityRole="radio"
                accessibilityState={{ checked: voiceId === undefined }}
                onPress={() => setVoiceId(undefined)}
                style={styles.option}
              >
                <Text style={styles.label}>System default</Text>
                {voiceId === undefined && <Text style={styles.action}>✓</Text>}
              </Pressable>
              {voices.map((voice) => (
                <Pressable
                  key={voice.identifier}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: voiceId === voice.identifier }}
                  onPress={() => setVoiceId(voice.identifier)}
                  style={styles.option}
                >
                  <View>
                    <Text style={styles.label}>{voice.name}</Text>
                    <Text style={styles.detail}>{voice.language}</Text>
                  </View>
                  {voiceId === voice.identifier && <Text style={styles.action}>✓</Text>}
                </Pressable>
              ))}
            </ScrollView>
          </View>
        </View>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  trigger: { position: 'absolute', right: 16, backgroundColor: '#fff', padding: 8, borderRadius: 8 },
  action: { color: '#005FCC', fontSize: 14, fontWeight: '600' },
  overlay: { flex: 1, justifyContent: 'flex-end', backgroundColor: '#0005' },
  sheet: { maxHeight: '75%', backgroundColor: '#fff', padding: 20, paddingBottom: 36, borderTopLeftRadius: 16, borderTopRightRadius: 16 },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 },
  title: { color: '#222', fontSize: 18, fontWeight: '700' },
  label: { color: '#222', fontSize: 16 },
  preview: { alignSelf: 'flex-start', paddingVertical: 8, marginBottom: 4 },
  detail: { color: '#555', fontSize: 13 },
  list: { flexGrow: 0 },
  option: { minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: '#ddd' },
});
