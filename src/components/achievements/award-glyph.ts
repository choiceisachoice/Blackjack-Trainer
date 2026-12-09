import {
  AlarmClock, Award, BadgeCheck, Banknote, BookOpen, CalendarDays, CalendarRange, CircleCheck,
  CircleDollarSign, ClipboardList, Clock, Coffee, Coins, Crown, Dices, Dumbbell, Eye, Flame, Gem,
  GraduationCap, Hash, Heart, Medal, Moon, NotebookPen, ScrollText, Shield, Spade, Sparkles, Star,
  Target, Timer, Trophy, Watch, Wind, Zap, type LucideIcon,
} from 'lucide-react'

/**
 * The award catalogue names each award's picture with an emoji. Emoji are a
 * different drawing on every platform and sit on a medal like a sticker, so
 * the medal strikes a line icon instead — the emoji stays the catalogue's key
 * for it (and is still what a toast's text fallback would show).
 *
 * Keys are the emoji without the variation selector (U+FE0F), so "⏱️" and "⏱"
 * are one entry.
 */
const GLYPHS: Record<string, LucideIcon> = {
  '🔥': Flame,
  '🎯': Target,
  '🃏': Spade,
  '♠': Spade,
  '🔢': Hash,
  '📝': NotebookPen,
  '💰': Coins,
  '🏆': Trophy,
  '🎰': Dices,
  '📋': ClipboardList,
  '✅': CircleCheck,
  '⏱': Timer,
  '🌟': Sparkles,
  '💯': BadgeCheck,
  '👑': Crown,
  '⭐': Star,
  '⚡': Zap,
  '⏰': AlarmClock,
  '🛡': Shield,
  '📜': ScrollText,
  '💨': Wind,
  '🎓': GraduationCap,
  '🌙': Moon,
  '☕': Coffee,
  '🤑': CircleDollarSign,
  '🕐': Clock,
  '📚': BookOpen,
  '📆': CalendarRange,
  '📅': CalendarDays,
  '💵': Banknote,
  '💪': Dumbbell,
  '💚': Heart,
  '💎': Gem,
  '👁': Eye,
  '🏅': Medal,
  '⌚': Watch,
}

/**
 * The line icon struck into an award's medal.
 *
 * @param emoji - The award's `icon` from the catalogue
 * @returns Its icon, or a plain award ribbon for an emoji not mapped yet
 */
export function awardGlyph(emoji: string): LucideIcon {
  return GLYPHS[emoji.replace(/️/g, '')] ?? Award
}

/**
 * Whether an emoji has its own icon (the test walks the catalogue with this,
 * so a new award cannot silently fall back to the generic ribbon).
 *
 * @param emoji - The award's `icon` from the catalogue
 */
export function hasAwardGlyph(emoji: string): boolean {
  return emoji.replace(/️/g, '') in GLYPHS
}
