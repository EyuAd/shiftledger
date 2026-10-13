import React from 'react';
import { Text, View, ViewStyle } from 'react-native';
import { router } from 'expo-router';
import { money } from './domain';
import { compareWeeks, weeklyPace } from './insights';
import { useLedger } from './store';
import { Button, Card, Icon, useTheme } from './ui';

type InsightCardProps = { style?: ViewStyle; now?: Date };

export function WeeklyPaceCard({ style, now = new Date() }: InsightCardProps) {
  const { colors, ui } = useTheme();
  const { ledger } = useLedger();
  const pace = weeklyPace(ledger, now);
  const m = (amount: number) => money(amount, ledger.settings.currency);
  const progressPercent = Math.floor(pace.progress * 100);
  const progressDescription = `${m(pace.profit)} operating profit toward a ${m(pace.goal)} goal`;
  return <Card style={style}>
    <View style={ui.between}><Text accessibilityRole="header" style={ui.section}>Your weekly goal</Text><Icon name={pace.reached ? 'checkmark-circle-outline' : 'flag-outline'} /></View>
    {pace.hasGoal ? <>
      <View style={[ui.between, { flexWrap: 'wrap', alignItems: 'flex-end' }]}>
        <Text style={{ color: pace.reached ? colors.green : colors.ink, fontSize: 36, fontWeight: '700', letterSpacing: -1, fontVariant: ['tabular-nums'] }}>{progressPercent}%</Text>
        <Text style={ui.small}>{pace.reached ? 'Goal reached' : `${pace.daysRemaining} ${pace.daysRemaining === 1 ? 'day' : 'days'} left, including today`}</Text>
      </View>
      <View accessible accessibilityRole="progressbar" accessibilityLabel="Weekly profit goal" accessibilityValue={{ min: 0, max: 100, now: progressPercent, text: progressDescription }} aria-valuemin={0} aria-valuemax={100} aria-valuenow={progressPercent} aria-valuetext={progressDescription} style={{ height: 8, borderRadius: 5, backgroundColor: colors.border, overflow: 'hidden' }}>
        <View style={{ height: 8, borderRadius: 5, width: `${pace.progress * 100}%`, backgroundColor: colors.green }} />
      </View>
      <View style={[ui.between, { flexWrap: 'wrap' }]}><Text style={[ui.small, { color: pace.profit < 0 ? colors.red : colors.muted }]}>{m(pace.profit)} profit</Text><Text style={ui.small}>of {m(pace.goal)}</Text></View>
      <View style={{ backgroundColor: colors.mint, borderRadius: 16, padding: 16, gap: 6 }}>
        <Text style={{ color: colors.green, fontWeight: '700', fontSize: 21, fontVariant: ['tabular-nums'] }}>{pace.reached ? 'You reached your goal' : `${m(pace.neededPerDay ?? 0)} / day`}</Text>
        <Text style={{ color: colors.green, fontSize: 12, lineHeight: 19 }}>{pace.reached ? pace.profit > pace.goal ? `${m(pace.profit - pace.goal)} beyond this week’s target. Every shift adds up.` : 'Your recorded operating profit has met this week’s target.' : `Average profit needed to close the ${m(pace.remaining)} gap by Sunday.`}</Text>
      </View>
      <Text style={ui.small}>Based on recorded profit before your reserve. This is a target, not a forecast.</Text>
    </> : <Text style={ui.subtitle}>Give your week a target. Set a profit goal to see your progress and the daily amount needed.</Text>}
    <Button secondary compact onPress={() => router.push('/settings')}>{pace.hasGoal ? 'Adjust goal' : 'Set a weekly goal'}</Button>
  </Card>;
}

export function WeekComparisonCard({ style, now = new Date() }: InsightCardProps) {
  const { colors, ui } = useTheme();
  const { ledger } = useLedger();
  const comparison = compareWeeks(ledger, now);
  const m = (amount: number) => money(amount, ledger.settings.currency);
  const positive = comparison.change >= 0;
  const shortDate = (date: string) => new Date(`${date}T12:00:00`).toLocaleDateString('en', { month: 'short', day: 'numeric' });
  return <Card style={style}>
    <View style={ui.between}><Text accessibilityRole="header" style={ui.section}>Week in perspective</Text><Icon name="analytics-outline" /></View>
    <Text style={ui.small}>Operating profit · same weekdays last week</Text>
    {comparison.hasComparison ? <>
      <View style={[ui.row, { flexWrap: 'wrap', gap: 8 }]}>
        <Icon name={comparison.change === 0 ? 'remove-outline' : positive ? 'trending-up-outline' : 'trending-down-outline'} color={comparison.change === 0 ? colors.muted : positive ? colors.green : colors.red} size={23} />
        <Text style={{ color: comparison.change === 0 ? colors.muted : positive ? colors.green : colors.red, fontSize: 25, fontWeight: '700', letterSpacing: -0.6, fontVariant: ['tabular-nums'], flexShrink: 1 }}>{comparison.change === 0 ? 'No change' : `${positive ? '+' : '−'}${m(Math.abs(comparison.change))}`}</Text>
      </View>
      {comparison.change !== 0 && comparison.changePercent !== null && <Text style={ui.text}>{Math.abs(comparison.changePercent).toFixed(1)}% {positive ? 'higher' : 'lower'} than the same {comparison.elapsedDays === 1 ? 'day' : `${comparison.elapsedDays} days`} last week</Text>}
    </> : <Text style={ui.subtitle}>{!comparison.current.recordCount ? 'Log this week’s earnings and costs to see how your profit compares.' : 'Your comparison will appear when you have records for the same weekdays last week.'}</Text>}
    <View style={{ gap: 12, backgroundColor: colors.bg, borderRadius: 16, padding: 15 }}>
      {[
        { label: `This week · ${shortDate(comparison.start)}–${shortDate(comparison.end)}`, total: comparison.current },
        { label: `Last week · ${shortDate(comparison.previousStart)}–${shortDate(comparison.previousEnd)}`, total: comparison.previous },
      ].map(row => <View key={row.label} style={[ui.between, { flexWrap: 'wrap' }]}><Text style={ui.small}>{row.label}</Text><Text style={{ color: row.total.profit < 0 ? colors.red : colors.ink, fontWeight: '600', fontSize: 15, fontVariant: ['tabular-nums'] }}>{row.total.recordCount ? m(row.total.profit) : 'No records'}</Text></View>)}
    </View>
    <Text style={ui.small}>Includes today so far. Results reflect the income and costs you have logged.</Text>
  </Card>;
}
