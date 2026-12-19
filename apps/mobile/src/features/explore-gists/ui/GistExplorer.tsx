import { useEffect, useMemo, useRef } from 'react'
import { View, Text, StyleSheet, Pressable, BackHandler } from 'react-native'
import { INNER_SKY, stopFlight } from '@cosimosi/universe'
import type { InnerSkyVisit } from '@cosimosi/universe-render'
import {
  AltitudeIcon,
  BackIcon,
  DropdownIcon,
  GalaxyIcon,
  ICON_SIZE_LG,
  ResetIcon,
  tokens,
} from '@cosimosi/ui'
import { useScreenInsets } from '../../../shared/native/index.ts'
import { flightDirections, m } from '../../../shared/i18n/index.ts'
import { innerSkyGestures } from './inner-sky-gestures.ts'

const moveIcons = {
  KeyA: <BackIcon size={ICON_SIZE_LG} />,
  KeyW: <BackIcon size={ICON_SIZE_LG} rotate={90} />,
  KeyD: <BackIcon size={ICON_SIZE_LG} rotate={180} />,
  KeyQ: <AltitudeIcon size={ICON_SIZE_LG} rotate={180} />,
  KeyS: <BackIcon size={ICON_SIZE_LG} rotate={270} />,
  KeyE: <AltitudeIcon size={ICON_SIZE_LG} />,
}

export function GistExplorer({ visit }: { visit: InnerSkyVisit }) {
  const { flight, phase, quote, count, enter, leave, pick, travel, select, focus, selected } = visit
  const { top, bottom } = useScreenInsets()
  const size = useRef({ width: 1, height: 1 })
  const gestures = useMemo(
    () =>
      flight
        ? innerSkyGestures(flight, (x, y) =>
            pick(
              (x * flight.width) / size.current.width,
              (y * flight.height) / size.current.height,
            ),
          )
        : null,
    [flight, pick],
  )
  useEffect(() => {
    if (!flight || quote) return
    const back = BackHandler.addEventListener('hardwareBackPress', () => {
      leave()
      return true
    })
    return () => {
      back.remove()
      stopFlight(flight)
    }
  }, [flight, quote, leave])
  if (!flight || !gestures)
    return count ? (
      <View
        style={[styles.enter, { bottom: bottom + tokens.spacing[6] * 4 }]}
        pointerEvents="box-none"
      >
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={m.inner_sky_enter()}
          onPress={enter}
          style={styles.pill}
        >
          <GalaxyIcon size={ICON_SIZE_LG} />
          <Text style={styles.text}>
            {m.inner_sky_name()} · {count}
          </Text>
        </Pressable>
      </View>
    ) : null
  const moves = flightDirections()
  return (
    <View
      style={StyleSheet.absoluteFill}
      pointerEvents={quote ? 'none' : 'auto'}
      accessibilityElementsHidden={!!quote}
    >
      <View
        style={StyleSheet.absoluteFill}
        onLayout={(event) => {
          size.current = event.nativeEvent.layout
        }}
        onStartShouldSetResponder={() => true}
        onResponderGrant={(e) => gestures.start(e.nativeEvent.touches)}
        onResponderMove={(e) => gestures.move(e.nativeEvent.touches)}
        onResponderRelease={() => gestures.release()}
        onResponderTerminate={() => gestures.cancel()}
      />
      <View style={[styles.header, { top: top + tokens.spacing[4] }]} pointerEvents="box-none">
        <View>
          <Text style={styles.title}>{m.inner_sky_name()}</Text>
          <Text style={styles.hint}>
            {m.inner_sky_count({ count })} · 1 / {INNER_SKY.scale}
          </Text>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={m.inner_sky_leave()}
          onPress={leave}
          style={styles.pill}
        >
          <BackIcon size={ICON_SIZE_LG} />
        </Pressable>
      </View>
      {phase === 'inside' && (
        <View
          style={[styles.footer, { bottom: bottom + tokens.spacing[4] }]}
          pointerEvents="box-none"
        >
          <View style={styles.pad} pointerEvents="box-none">
            {moves.map(([code, label]) => (
              <Pressable
                key={code}
                accessibilityRole="button"
                accessibilityLabel={label}
                style={styles.move}
                onPressIn={() => flight.keys.add(code)}
                onPressOut={() => flight.keys.delete(code)}
              >
                {moveIcons[code]}
              </Pressable>
            ))}
          </View>
          <View style={styles.row}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={m.inner_sky_previous()}
              style={styles.move}
              onPress={() => travel(-1)}
            >
              <DropdownIcon size={ICON_SIZE_LG} rotate={90} />
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={focus >= 0 ? m.inner_sky_read() : m.inner_sky_name()}
              style={styles.label}
              onPress={() => (focus >= 0 ? select(focus) : travel(1))}
            >
              <Text style={styles.text} numberOfLines={1}>
                {focus >= 0 ? selected : m.inner_sky_name()}
              </Text>
              {focus >= 0 && <Text style={styles.hint}>{m.inner_sky_read()}</Text>}
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={m.inner_sky_next()}
              style={styles.move}
              onPress={() => travel(1)}
            >
              <DropdownIcon size={ICON_SIZE_LG} rotate={270} />
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={m.inner_sky_reset()}
              style={styles.move}
              onPress={() => travel(0)}
            >
              <ResetIcon size={ICON_SIZE_LG} />
            </Pressable>
          </View>
          <Text style={styles.hint}>{m.inner_sky_touch()}</Text>
        </View>
      )}
    </View>
  )
}
const gap = tokens.spacing[2]
const edge = tokens.spacing[4]
const size = tokens.spacing[6] * 2
const capsule = {
  backgroundColor: tokens.color.bg,
  borderRadius: size,
  borderColor: tokens.color['text-muted'],
  borderWidth: StyleSheet.hairlineWidth,
}
const styles = StyleSheet.create({
  enter: { position: 'absolute', alignSelf: 'center' },
  header: {
    position: 'absolute',
    left: edge,
    right: edge,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  footer: { position: 'absolute', left: edge, right: edge, gap, alignItems: 'center' },
  title: { color: tokens.color.text, fontSize: tokens.fontSize.lg, fontWeight: '600' },
  hint: { color: tokens.color['text-muted'], fontSize: tokens.fontSize.xs },
  text: { color: tokens.color.text, fontSize: tokens.fontSize.sm },
  pill: {
    ...capsule,
    flexDirection: 'row',
    alignItems: 'center',
    gap,
    paddingHorizontal: edge,
    minHeight: size,
    justifyContent: 'center',
  },
  row: {
    ...capsule,
    flexDirection: 'row',
    alignItems: 'center',
    maxWidth: '100%',
    padding: gap / 2,
    gap: gap / 2,
  },
  label: {
    flexShrink: 1,
    paddingHorizontal: gap,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: size,
  },
  pad: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    width: 3 * size + gap * 2,
    alignSelf: 'flex-start',
    gap,
  },
  move: { ...capsule, width: size, height: size, alignItems: 'center', justifyContent: 'center' },
})
