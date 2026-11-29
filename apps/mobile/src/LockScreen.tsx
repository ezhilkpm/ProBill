import React, { useEffect, useState } from 'react';
import { Image, Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import * as LocalAuthentication from 'expo-local-authentication';
import { useMobileStore } from './store';

type LockMode = 'PIN' | 'PATTERN';

export function LockScreen() {
  const { api, user, loginWithCredentials, unlockSession, logout } = useMobileStore();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [mode, setMode] = useState<LockMode>('PIN');
  const [pin, setPin] = useState('');
  const [patternDots, setPatternDots] = useState<number[]>([]);
  const [bioAvailable, setBioAvailable] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [restaurantName, setRestaurantName] = useState('BistroPOS');
  const [logoUrl, setLogoUrl] = useState('');

  useEffect(() => {
    api
      .getConfig()
      .then((cfg) => {
        if (cfg.billSettings?.restaurantName) {
          setRestaurantName(cfg.billSettings.restaurantName);
        }
        if (cfg.billSettings?.appLogoUrl) {
          setLogoUrl(cfg.billSettings.appLogoUrl);
        }
      })
      .catch(() => {});
  }, [api]);

  useEffect(() => {
    if (Platform.OS === 'web') return;
    LocalAuthentication.hasHardwareAsync()
      .then(async (hasHw) => {
        if (!hasHw) return;
        const enrolled = await LocalAuthentication.isEnrolledAsync();
        setBioAvailable(enrolled);
      })
      .catch(() => {});
  }, []);

  const handleSignIn = async () => {
    if (!username.trim() || !password) {
      setError('Enter username/email and password');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await loginWithCredentials(username.trim(), password);
      setPassword('');
      setPin('');
      setPatternDots([]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Invalid username or password');
    } finally {
      setBusy(false);
    }
  };

  const verifyCode = async (lockMode: LockMode, code: string) => {
    setBusy(true);
    setError(null);
    try {
      const res = await api.verifyMobileLock({ mode: lockMode, code, userId: user?.id });
      unlockSession(res.user, res.token);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Invalid PIN or Pattern');
      if (lockMode === 'PIN') setPin('');
      if (lockMode === 'PATTERN') setPatternDots([]);
    } finally {
      setBusy(false);
    }
  };

  const handlePinDigit = (d: string) => {
    if (busy || pin.length >= 4) return;
    const next = pin + d;
    setPin(next);
    setError(null);
    if (next.length === 4) {
      void verifyCode('PIN', next);
    }
  };

  const handlePatternDot = (dot: number) => {
    if (busy) return;
    setError(null);
    setPatternDots((prev) => (prev.includes(dot) ? prev : [...prev, dot]));
  };

  const handleBiometric = async () => {
    setError(null);
    try {
      const result = await LocalAuthentication.authenticateAsync({
        promptMessage: 'Unlock BistroPOS with Face / Fingerprint',
        cancelLabel: 'Use PIN / Pattern',
      });
      if (result.success) {
        unlockSession(null);
      } else {
        setError('Biometric verification cancelled or failed. Use PIN or Pattern.');
      }
    } catch {
      setError('Biometric unlock unavailable on this device.');
    }
  };

  return (
    <View style={styles.container}>
      {logoUrl ? (
        <Image
          source={{ uri: logoUrl }}
          style={{ width: 64, height: 64, borderRadius: 16, marginBottom: 6 }}
          resizeMode="cover"
        />
      ) : null}
      <Text style={styles.brand}>🔐 {restaurantName}</Text>
      {!user ? (
        <>
          <Text style={styles.sub}>
            Staff &amp; Admin Sign In · Mobile Lock applies after login
          </Text>
          <View style={styles.card}>
            <Text style={styles.loginLabel}>Username or Email</Text>
            <TextInput
              style={styles.input}
              placeholder="e.g. admin@bistro-pos.dev or Maya Lin"
              placeholderTextColor="#94a3b8"
              autoCapitalize="none"
              autoCorrect={false}
              value={username}
              onChangeText={(t) => {
                setUsername(t);
                setError(null);
              }}
            />
            <Text style={styles.loginLabel}>Password</Text>
            <TextInput
              style={styles.input}
              placeholder="Enter password"
              placeholderTextColor="#94a3b8"
              secureTextEntry
              value={password}
              onChangeText={(t) => {
                setPassword(t);
                setError(null);
              }}
              onSubmitEditing={() => void handleSignIn()}
            />
            <Pressable
              style={[styles.loginBtn, busy && { opacity: 0.6 }]}
              disabled={busy}
              onPress={() => void handleSignIn()}
            >
              <Text style={styles.loginBtnText}>{busy ? 'Signing in...' : 'Sign In & Continue'}</Text>
            </Pressable>
          </View>
          {error ? <Text style={styles.error}>{error}</Text> : null}
        </>
      ) : (
        <>
          <Text style={styles.sub}>
            Signed in as {user.name} ({user.role}) · Unlock with PIN, Pattern, or Biometric
          </Text>

      <View style={styles.modeRow}>
        <Pressable
          style={[styles.modeBtn, mode === 'PIN' && styles.modeBtnActive]}
          onPress={() => {
            setMode('PIN');
            setError(null);
          }}
        >
          <Text style={[styles.modeText, mode === 'PIN' && styles.modeTextActive]}>🔢 PIN</Text>
        </Pressable>
        <Pressable
          style={[styles.modeBtn, mode === 'PATTERN' && styles.modeBtnActive]}
          onPress={() => {
            setMode('PATTERN');
            setError(null);
          }}
        >
          <Text style={[styles.modeText, mode === 'PATTERN' && styles.modeTextActive]}>⠿ Pattern</Text>
        </Pressable>
      </View>

      {mode === 'PIN' ? (
        <View style={styles.card}>
          <View style={styles.dotsRow}>
            {[0, 1, 2, 3].map((i) => (
              <View key={i} style={[styles.pinDot, i < pin.length && styles.pinDotFilled]} />
            ))}
          </View>

          <View style={styles.keypad}>
            {['1', '2', '3', '4', '5', '6', '7', '8', '9', 'C', '0', '⌫'].map((key) => (
              <Pressable
                key={key}
                style={styles.keyBtn}
                onPress={() => {
                  if (key === 'C') {
                    setPin('');
                    setError(null);
                  } else if (key === '⌫') {
                    setPin((p) => p.slice(0, -1));
                  } else {
                    handlePinDigit(key);
                  }
                }}
              >
                <Text style={styles.keyText}>{key}</Text>
              </Pressable>
            ))}
          </View>
          <Text style={styles.hint}>Default Staff PIN: 1234</Text>
        </View>
      ) : (
        <View style={styles.card}>
          <Text style={styles.hint}>Tap dots in sequence to draw pattern (Default: 1 → 2 → 3 → 6)</Text>
          <View style={styles.patternGrid}>
            {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((dot) => {
              const idx = patternDots.indexOf(dot);
              const selected = idx !== -1;
              return (
                <Pressable
                  key={dot}
                  style={[styles.patternDot, selected && styles.patternDotSelected]}
                  onPress={() => handlePatternDot(dot)}
                >
                  <Text style={[styles.patternDotText, selected && { color: '#131921' }]}>
                    {selected ? idx + 1 : dot}
                  </Text>
                </Pressable>
              );
            })}
          </View>
          <View style={{ flexDirection: 'row', gap: 10, width: '100%' }}>
            <Pressable
              style={[styles.actionBtn, { backgroundColor: '#37475a' }]}
              onPress={() => setPatternDots([])}
            >
              <Text style={styles.actionText}>Clear</Text>
            </Pressable>
            <Pressable
              style={[styles.actionBtn, { backgroundColor: '#febd69' }]}
              onPress={() => {
                if (patternDots.length < 3) {
                  setError('Select at least 3 dots');
                  return;
                }
                void verifyCode('PATTERN', patternDots.join('-'));
              }}
            >
              <Text style={[styles.actionText, { color: '#131921' }]}>Unlock Pattern</Text>
            </Pressable>
          </View>
        </View>
      )}

      {bioAvailable && (
        <Pressable style={styles.bioBtn} onPress={handleBiometric}>
          <Text style={styles.bioText}>👆 Unlock with Face ID / Fingerprint</Text>
        </Pressable>
      )}

      <Pressable
        style={styles.switchBtn}
        onPress={() => {
          setPin('');
          setPatternDots([]);
          setError(null);
          logout();
        }}
      >
        <Text style={styles.switchText}>🔄 Switch User / Sign Out</Text>
      </Pressable>

      {error ? <Text style={styles.error}>{error}</Text> : null}
      </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#131921',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
    gap: 14,
  },
  brand: { color: '#febd69', fontSize: 22, fontWeight: '800' },
  sub: { color: '#cbd5e1', fontSize: 12, textAlign: 'center' },
  modeRow: { flexDirection: 'row', gap: 10 },
  modeBtn: {
    paddingHorizontal: 18,
    paddingVertical: 8,
    borderRadius: 18,
    backgroundColor: '#232f3e',
    borderWidth: 1,
    borderColor: '#37475a',
  },
  modeBtnActive: { backgroundColor: '#febd69', borderColor: '#febd69' },
  modeText: { color: '#fff', fontWeight: '700', fontSize: 13 },
  modeTextActive: { color: '#131921' },
  card: {
    width: '100%',
    maxWidth: 320,
    backgroundColor: '#232f3e',
    borderRadius: 16,
    padding: 18,
    alignItems: 'center',
    gap: 14,
  },
  dotsRow: { flexDirection: 'row', gap: 14, paddingVertical: 8 },
  pinDot: {
    width: 16,
    height: 16,
    borderRadius: 8,
    borderWidth: 2,
    borderColor: '#febd69',
  },
  pinDotFilled: { backgroundColor: '#febd69' },
  keypad: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 10,
    width: 240,
  },
  keyBtn: {
    width: 70,
    height: 54,
    borderRadius: 12,
    backgroundColor: '#37475a',
    alignItems: 'center',
    justifyContent: 'center',
  },
  keyText: { color: '#fff', fontSize: 20, fontWeight: '700' },
  patternGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 16,
    width: 220,
    paddingVertical: 6,
  },
  patternDot: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: '#37475a',
    borderWidth: 2,
    borderColor: '#94a3b8',
    alignItems: 'center',
    justifyContent: 'center',
  },
  patternDotSelected: { backgroundColor: '#febd69', borderColor: '#fff' },
  patternDotText: { color: '#fff', fontWeight: '800', fontSize: 15 },
  actionBtn: { flex: 1, paddingVertical: 10, borderRadius: 10, alignItems: 'center' },
  actionText: { color: '#fff', fontWeight: '800', fontSize: 13 },
  bioBtn: {
    backgroundColor: '#007185',
    paddingHorizontal: 18,
    paddingVertical: 12,
    borderRadius: 20,
  },
  bioText: { color: '#fff', fontWeight: '800', fontSize: 13 },
  hint: { color: '#94a3b8', fontSize: 11, textAlign: 'center' },
  error: { color: '#fca5a5', fontSize: 13, fontWeight: '700', textAlign: 'center' },
  loginLabel: { color: '#cbd5e1', fontSize: 12, fontWeight: '700', alignSelf: 'flex-start' },
  input: {
    width: '100%',
    backgroundColor: '#131921',
    color: '#ffffff',
    borderWidth: 1,
    borderColor: '#37475a',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
  },
  loginBtn: {
    width: '100%',
    backgroundColor: '#febd69',
    paddingVertical: 12,
    borderRadius: 10,
    alignItems: 'center',
    marginTop: 4,
  },
  loginBtnText: { color: '#131921', fontWeight: '800', fontSize: 14 },
  switchBtn: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#37475a',
  },
  switchText: { color: '#cbd5e1', fontSize: 12, fontWeight: '700' },
});
