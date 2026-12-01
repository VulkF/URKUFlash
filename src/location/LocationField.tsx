import { useEffect, useRef, useState } from 'react';
import { Text, View } from 'react-native';
import { Button, Card, commonStyles, Field, Notice } from '../components/ui';
import { getErrorMessage } from '../domain/errors';
import { getCurrentLocation } from './locationService';
import { locationInputFromPoint, readLocationInput } from './geo';
import type { LocationInputValue } from './types';

export function LocationField({ title, value, onChange, helper }: { title: string; value: LocationInputValue; onChange: (value: LocationInputValue) => void; helper?: string }) {
  const [expanded, setExpanded] = useState(!!value.latitude || !!value.longitude);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const controller = useRef<AbortController | null>(null);
  const mounted = useRef(true);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; controller.current?.abort(); }; }, []);
  async function capture() {
    setBusy(true); setError(''); controller.current?.abort(); const cancellation = new AbortController(); controller.current = cancellation;
    try { const fix = await getCurrentLocation(cancellation.signal); if (!mounted.current || cancellation.signal.aborted) return; onChange(locationInputFromPoint(fix, fix.accuracy, fix.capturedAt)); setExpanded(true); }
    catch (cause) { if (mounted.current && !cancellation.signal.aborted) setError(getErrorMessage(cause)); }
    finally { if (mounted.current && !cancellation.signal.aborted) setBusy(false); }
  }
  function update(field: 'latitude' | 'longitude', text: string) { setError(''); onChange({ ...value, [field]: text, accuracy: null, capturedAt: null }); }
  function validate() { try { readLocationInput(value); setError(''); } catch (cause) { setError(getErrorMessage(cause)); } }
  return <Card><Text style={{ ...commonStyles.body, fontWeight: '700' }}>{title} · opcional</Text><Text style={commonStyles.caption}>{helper ?? 'Puedes usar el GPS o ingresar ambas coordenadas manualmente. La dirección escrita sigue siendo válida sin GPS.'}</Text><Button title="Usar ubicación de este teléfono" icon="locate-outline" variant="secondary" loading={busy} onPress={() => { void capture(); }} />
    <Button title={expanded ? 'Ocultar coordenadas' : 'Ingresar coordenadas manualmente'} variant="ghost" onPress={() => setExpanded(!expanded)} />
    {expanded ? <View style={{ gap: 10 }}><Field label="Latitud (−90 a 90)" placeholder="Ej. 0.4185" value={value.latitude} onChangeText={(text) => update('latitude', text)} onBlur={validate} keyboardType="numbers-and-punctuation" autoCapitalize="none" maxLength={25} /><Field label="Longitud (−180 a 180)" placeholder="Ej. −78.1942" value={value.longitude} onChangeText={(text) => update('longitude', text)} onBlur={validate} keyboardType="numbers-and-punctuation" autoCapitalize="none" maxLength={25} />{value.latitude || value.longitude ? <Button title="Quitar coordenadas" variant="ghost" onPress={() => { onChange(locationInputFromPoint(null)); setError(''); }} /> : null}</View> : null}
    {value.accuracy !== null ? <Text style={commonStyles.caption}>Precisión indicada por el teléfono: ±{Math.round(value.accuracy)} m.</Text> : null}{error ? <Notice tone="warning">{error}</Notice> : null}
  </Card>;
}
