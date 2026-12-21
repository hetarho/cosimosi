import { useEffect, useMemo, useRef } from 'react'
import { View, Text, StyleSheet, Pressable, BackHandler } from 'react-native'
import { stopFlight } from '@cosimosi/universe'
import type { InnerSkyVisit } from '@cosimosi/universe-render'
import {
  ArrivalIcon,
  ICON_SIZE_LG,
  InnerSkyIcon,
  MOVE_ICONS,
  LeaveInnerSkyIcon,
  NextStarIcon,
  PreviousStarIcon,
  tokens,
} from '@cosimosi/ui'
import { useScreenInsets } from '../../../shared/native/index.ts'
import { flightDirections, m } from '../../../shared/i18n/index.ts'
import { innerSkyGestures } from './inner-sky-gestures.ts'

const ink = tokens.color.text

export function GistExplorer({ visit }: { visit: InnerSkyVisit }) {
  const { flight, phase, quote, count, enter, leave, pick, travel, select, focus, selected } = visit
  const { bottom } = useScreenInsets()
  const layout = useRef({ width: 1, height: 1 })
  const gestures = useMemo(
    () =>
      flight
        ? innerSkyGestures(flight, (x, y) =>
            pick(
              (x * flight.width) / layout.current.width,
              (y * flight.height) / layout.current.height,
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
  const inside = !!flight && !!gestures
  if (!inside && !count) return null
  const moves = flightDirections()
  // UI-69: one inner-sky control in one place above writing, entering outside and leaving inside.
  const controlBottom = bottom + CHROME_BOTTOM_STACK
  return (
    <View
      style={StyleSheet.absoluteFill}
      pointerEvents={quote ? 'none' : 'box-none'}
      accessibilityElementsHidden={!!quote}
    >
      {inside && (
        <View
          testID="inner-sky-surface"
          style={StyleSheet.absoluteFill}
          onLayout={(event) => {
            layout.current = event.nativeEvent.layout
          }}
          onStartShouldSetResponder={() => true}
          onResponderGrant={(e) => gestures.start(e.nativeEvent.touches)}
          onResponderMove={(e) => gestures.move(e.nativeEvent.touches)}
          onResponderRelease={() => gestures.release()}
          onResponderTerminate={() => gestures.cancel()}
        />
      )}
      <View style={[styles.enter, { bottom: controlBottom }]} pointerEvents="box-none">
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={inside ? m.inner_sky_leave() : m.inner_sky_enter()}
          onPress={inside ? leave : enter}
          style={styles.pill}
        >
          {inside ? (
            <LeaveInnerSkyIcon size={ICON_SIZE_LG} color={ink} />
          ) : (
            <InnerSkyIcon size={ICON_SIZE_LG} color={ink} />
          )}
          <Text style={styles.text}>
            {inside ? m.inner_sky_leave() : `${m.inner_sky_name()} · ${count}`}
          </Text>
        </Pressable>
      </View>
      {inside && phase === 'inside' && (
        <View
          style={[styles.footer, { bottom: controlBottom + controlSize + gap }]}
          pointerEvents="box-none"
        >
          <View style={styles.pad} pointerEvents="box-none">
            {moves.map(([code, label, icon]) => {
              const Icon = MOVE_ICONS[icon]
              return (
                <Pressable
                  key={code}
                  accessibilityRole="button"
                  accessibilityLabel={label}
                  style={styles.move}
                  onPressIn={() => flight.keys.add(code)}
                  onPressOut={() => flight.keys.delete(code)}
                >
                  <Icon color={ink} />
                </Pressable>
              )
            })}
          </View>
          <View style={styles.row}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={m.inner_sky_previous()}
              style={styles.move}
              onPress={() => travel(-1)}
            >
              <PreviousStarIcon color={ink} />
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
              <NextStarIcon color={ink} />
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={m.inner_sky_reset()}
              style={styles.move}
              onPress={() => travel(0)}
            >
              <ArrivalIcon color={ink} />
            </Pressable>
          </View>
        </View>
      )}
    </View>
  )
}
const gap = tokens.spacing[2]
const edge = tokens.spacing[4]
const controlSize = tokens.spacing[6] * 2
// The universe page's bottom stack: the writing control above the device inset plus its breathing
// room. The inner-sky control sits just above it, and the stepper above that.
const CHROME_BOTTOM_STACK = tokens.spacing[6] * 4
const capsule = {
  backgroundColor: tokens.color.bg,
  borderRadius: controlSize,
  borderColor: tokens.color['text-muted'],
  borderWidth: StyleSheet.hairlineWidth,
}
const styles = StyleSheet.create({
  enter: { position: 'absolute', alignSelf: 'center' },
  footer: { position: 'absolute', left: edge, right: edge, gap, alignItems: 'center' },
  hint: { color: tokens.color['text-muted'], fontSize: tokens.fontSize.xs },
  text: { color: tokens.color.text, fontSize: tokens.fontSize.sm },
  pill: {
    ...capsule,
    flexDirection: 'row',
    alignItems: 'center',
    gap,
    paddingHorizontal: edge,
    minHeight: controlSize,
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
    minHeight: controlSize,
  },
  pad: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    width: 3 * controlSize + gap * 2,
    alignSelf: 'flex-start',
    gap,
  },
  move: {
    ...capsule,
    width: controlSize,
    height: controlSize,
    alignItems: 'center',
    justifyContent: 'center',
  },
})
