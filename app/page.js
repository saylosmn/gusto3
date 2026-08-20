'use client'

import React, { useState, useEffect, useCallback, useMemo } from 'react'
import { IntlMessageFormat } from 'intl-messageformat'
import { MESSAGES, LOCALES } from '@/lib/messages'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Label } from '@/components/ui/label'
import { Separator } from '@/components/ui/separator'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Sheet, SheetContent, SheetTrigger, SheetTitle, SheetHeader } from '@/components/ui/sheet'
import { Dialog, DialogContent } from '@/components/ui/dialog'
import { Toaster } from '@/components/ui/sonner'
import { toast } from 'sonner'
import {
  MapPin, Phone, Clock, Star, Search, X, Navigation, ArrowRight, Flame, Award, Leaf,
  Menu as MenuIcon, Check, Wine, Globe, Utensils, ChevronRight, CalendarCheck, Wheat,
} from 'lucide-react'

/* ------------------------------------------------------------------ helpers */
const LOCALE_CODES = LOCALES.map((l) => l.code)
const SHARED_PAGES = ['branches', 'about', 'contact']
// Web3Forms access key — сервер мэйл явуулж чадаагүй үед browser-аас дахин илгээхэд
// ашиглана. Энэ түлхүүр нээлттэй байхаар зохиогдсон бөгөөд зөвхөн эзний хаяг руу илгээнэ.
const WEB3FORMS_KEY = process.env.NEXT_PUBLIC_WEB3FORMS_ACCESS_KEY || ''
const HERO_IMG = 'https://images.unsplash.com/photo-1414235077428-338989a2e8c0?crop=entropy&cs=srgb&fm=jpg&ixid=M3w4NTYxODF8MHwxfHNlYXJjaHwxfHxmaW5lJTIwZGluaW5nfGVufDB8fHx8MTc4NzE1ODE0NHww&ixlib=rb-4.1.0&q=85'
const WINE_IMG = 'https://images.unsplash.com/photo-1553361371-9b22f78e8b1d?crop=entropy&cs=srgb&fm=jpg&ixid=M3w4NjA1NzB8MHwxfHNlYXJjaHwxfHx3aW5lJTIwc2VydmljZXxlbnwwfHx8fDE3ODcxNTgxMzd8MA&ixlib=rb-4.1.0&q=85'

function makeT(locale) {
  return (key, values) => {
    const msg = (MESSAGES[locale] && MESSAGES[locale][key]) || MESSAGES.mn[key] || MESSAGES.en[key] || key
    if (values) {
      try { return new IntlMessageFormat(msg, locale).format(values) } catch (e) { return msg }
    }
    return msg
  }
}
function tc(obj, locale) {
  if (!obj) return ''
  return obj[locale] || obj.mn || obj.en || ''
}
function money(n, locale) {
  if (n == null || isNaN(n)) return null
  const loc = locale === 'mn' ? 'mn-MN' : locale
  try { return new Intl.NumberFormat(loc).format(n) + '\u20ae' } catch (e) { return new Intl.NumberFormat('en').format(n) + '\u20ae' }
}
function fmtTime(hhmm, locale) {
  if (!hhmm) return ''
  const [h, m] = hhmm.split(':').map(Number)
  const d = new Date(Date.UTC(2020, 0, 1, h, m))
  const loc = locale === 'mn' ? 'mn-MN' : locale
  try { return new Intl.DateTimeFormat(loc, { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'UTC' }).format(d) } catch (e) { return hhmm }
}
function toMin(hhmm) { const [h, m] = hhmm.split(':').map(Number); return h * 60 + m }
function nowUBClient() {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ulaanbaatar', weekday: 'short', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false }).formatToParts(new Date())
  const o = {}; parts.forEach((p) => { o[p.type] = p.value })
  const map = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 }
  const hour = o.hour === '24' ? '00' : o.hour
  return { weekday: map[o.weekday] ?? 0, minutes: Number(hour) * 60 + Number(o.minute), date: `${o.year}-${o.month}-${o.day}`, time: `${hour}:${o.minute}` }
}
function computeStatus(branch) {
  const hours = (branch && branch.openingHours) || []
  if (!hours.length) return { state: 'unknown' }
  const { weekday, minutes } = nowUBClient()
  const today = hours.find((h) => h.weekday === weekday && h.opensAt)
  if (!today) return { state: 'closed' }
  const openM = toMin(today.opensAt)
  const closeM = today.closesAt ? toMin(today.closesAt) : null
  if (minutes < openM) return { state: 'opensIn', opensAt: today.opensAt, diff: openM - minutes }
  if (closeM != null && minutes >= closeM) return { state: 'closed' }
  if (closeM != null) return { state: 'openUntil', closesAt: today.closesAt }
  return { state: 'openNow' }
}
const CD_UNITS = { en: ['h', 'm'], mn: ['\u0446', '\u043c'], ru: ['\u0447', '\u043c'], zh: ['\u65f6', '\u5206'], ko: ['\uc2dc\uac04', '\ubd84'], ja: ['\u6642\u9593', '\u5206'] }
function fmtCountdown(min, locale) {
  const u = CD_UNITS[locale] || CD_UNITS.en
  const h = Math.floor(min / 60), m = min % 60
  return h > 0 ? `${h}${u[0]} ${m}${u[1]}` : `${m}${u[1]}`
}
function haversine(a, b, c, d) {
  const R = 6371, r = Math.PI / 180
  const dLat = (c - a) * r, dLng = (d - b) * r
  const x = Math.sin(dLat / 2) ** 2 + Math.cos(a * r) * Math.cos(c * r) * Math.sin(dLng / 2) ** 2
  return R * 2 * Math.atan2(Math.sqrt(x), Math.sqrt(1 - x))
}
function hexToRgba(hex, a) {
  const h = hex.replace('#', '')
  const n = parseInt(h.length === 3 ? h.split('').map((c) => c + c).join('') : h, 16)
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${a})`
}
function setCookie(k, v) { document.cookie = `${k}=${v};path=/;max-age=31536000` }
function parsePath(pathname) {
  const parts = (pathname || '/').split('/').filter(Boolean)
  let locale = null, idx = 0
  if (parts[0] && LOCALE_CODES.includes(parts[0])) { locale = parts[0]; idx = 1 }
  const rest = parts.slice(idx)
  if (rest.length === 0) return { locale, view: 'home', branch: null, sub: null }
  if (SHARED_PAGES.includes(rest[0])) return { locale, view: rest[0], branch: null, sub: null }
  const sub = rest[1] || null
  const view = sub === 'menu' ? 'menu' : sub === 'reserve' ? 'reserve' : 'branch-home'
  return { locale, view, branch: rest[0], sub }
}
function overrideFor(item, branchId) { return (item.branchOverrides || []).find((o) => o.branchId === branchId) }
function itemPrice(item, branchId) { const o = overrideFor(item, branchId); return o && o.priceOverride != null ? o.priceOverride : item.basePrice }
function isServed(item, branchId) { const o = overrideFor(item, branchId); return o ? o.isServed !== false : true }
function isAvailable(item, branchId) { const o = overrideFor(item, branchId); return o ? o.isAvailable !== false : true }

/* ------------------------------------------------------------------ atoms */
function Stars({ rating }) {
  return (
    <span className="inline-flex items-center gap-1">
      <Star className="h-4 w-4 fill-current accent-text" />
      <span className="font-semibold tnum">{rating?.toFixed(1)}</span>
    </span>
  )
}
function LiveBadge({ branch, t, locale, size = 'sm' }) {
  const s = computeStatus(branch)
  const open = s.state === 'openNow' || s.state === 'openUntil'
  const unknown = s.state === 'unknown'
  let text = ''
  if (s.state === 'openNow') text = t('status.openNow')
  else if (s.state === 'openUntil') text = t('status.openUntil', { time: fmtTime(s.closesAt, locale) })
  else if (s.state === 'opensIn') text = t('status.opensIn', { time: fmtTime(s.opensAt, locale), countdown: fmtCountdown(s.diff, locale) })
  else if (s.state === 'unknown') text = t('status.hoursNotConfirmed')
  else text = t('status.closedNow')
  const dot = open ? 'bg-emerald-600' : unknown ? 'bg-amber-500' : 'bg-muted-foreground'
  return (
    <span className={`inline-flex items-center gap-2 ${size === 'lg' ? 'text-sm' : 'text-xs'} font-medium`}>
      <span className={`h-2 w-2 rounded-full ${dot} ${open ? 'animate-pulse' : ''}`} />
      <span className={open ? 'text-emerald-800' : 'text-muted-foreground'}>{text}</span>
    </span>
  )
}
function SectionTitle({ children, sub }) {
  return (
    <div className="mb-8">
      <h2 className="font-display text-3xl md:text-4xl tracking-tight">{children}</h2>
      <div className="mt-3 h-[3px] w-16 accent-bg retint rounded-full" />
      {sub ? <p className="mt-4 text-muted-foreground max-w-2xl">{sub}</p> : null}
    </div>
  )
}
function Tag({ icon: Icon, children }) {
  return (
    <span className="inline-flex items-center gap-1 rounded-full border border-border bg-secondary/60 px-2 py-0.5 text-[11px] font-medium text-secondary-foreground">
      {Icon ? <Icon className="h-3 w-3" /> : null}{children}
    </span>
  )
}

/* ------------------------------------------------------------------ header */
function Header({ t, locale, brand, branch, branches, switchLocale, switchBranch, navTo, view }) {
  const [open, setOpen] = useState(false)
  const nav = ['home', 'branches', 'menu', 'reserve', 'about', 'contact']
  const go = (v) => { setOpen(false); navTo(v) }
  return (
    <header className="sticky top-0 z-40 border-b border-border bg-background/85 backdrop-blur-md">
      <div className="container flex h-16 items-center justify-between gap-3">
        <button onClick={() => go('home')} className="flex items-center gap-2 shrink-0">
          <span className="h-6 w-1.5 rounded-full accent-bg retint" />
          <span className="font-display text-2xl leading-none">{brand?.name || 'Gusto'}</span>
        </button>

        <nav className="hidden lg:flex items-center gap-1">
          {nav.map((v) => (
            <button key={v} onClick={() => go(v)}
              className={`rounded-md px-3 py-2 text-sm font-medium transition-colors hover:bg-secondary ${((view === v) || (v === 'menu' && view === 'menu')) ? 'text-foreground' : 'text-muted-foreground'}`}>
              {t('nav.' + v)}
            </button>
          ))}
        </nav>

        <div className="flex items-center gap-2">
          {/* current branch indicator */}
          <span className="hidden md:inline-flex items-center gap-2 rounded-full border border-border px-3 py-1.5 text-xs">
            <span className="h-2.5 w-2.5 rounded-full accent-bg retint" />
            <span className="text-muted-foreground">{t('show.current')}</span>
            <span className="font-semibold">{tc(branch?.translations?.name, locale)}</span>
          </span>

          {/* branch switcher */}
          <Select value={branch?.slug} onValueChange={switchBranch}>
            <SelectTrigger className="h-9 w-[130px] text-xs"><SelectValue /></SelectTrigger>
            <SelectContent>
              {branches.map((b) => (
                <SelectItem key={b.slug} value={b.slug}>
                  <span className="inline-flex items-center gap-2">
                    <span className="h-2.5 w-2.5 rounded-full" style={{ background: b.accent }} />
                    {tc(b.translations?.name, locale)}
                  </span>
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          {/* language switcher */}
          <Select value={locale} onValueChange={switchLocale}>
            <SelectTrigger className="h-9 w-[112px] text-xs"><Globe className="h-3.5 w-3.5 mr-1" /><SelectValue /></SelectTrigger>
            <SelectContent>
              {LOCALES.map((l) => <SelectItem key={l.code} value={l.code}>{l.label}</SelectItem>)}
            </SelectContent>
          </Select>

          <Button onClick={() => go('reserve')} className="hidden sm:inline-flex accent-fill retint hover:opacity-90">
            {t('act.reserveNow')}
          </Button>

          <Sheet open={open} onOpenChange={setOpen}>
            <SheetTrigger asChild>
              <Button variant="outline" size="icon" className="lg:hidden"><MenuIcon className="h-5 w-5" /></Button>
            </SheetTrigger>
            <SheetContent side="right" className="w-72">
              <SheetHeader><SheetTitle className="font-display text-2xl">{brand?.name}</SheetTitle></SheetHeader>
              <div className="mt-6 flex flex-col gap-1">
                {nav.map((v) => (
                  <button key={v} onClick={() => go(v)} className="rounded-md px-3 py-2.5 text-left text-base font-medium hover:bg-secondary">{t('nav.' + v)}</button>
                ))}
              </div>
            </SheetContent>
          </Sheet>
        </div>
      </div>
    </header>
  )
}

/* ------------------------------------------------------------------ footer */
function Footer({ t, locale, brand, switchLocale }) {
  const year = new Date().getFullYear()
  return (
    <footer className="mt-24 border-t border-border bg-[#16181A] text-[#F2F3F0]">
      <div className="container py-12">
        <div className="flex flex-col gap-8 md:flex-row md:items-start md:justify-between">
          <div className="max-w-sm">
            <div className="font-display text-3xl">{brand?.name}</div>
            <p className="mt-3 text-sm text-white/70">{tc(brand?.tagline, locale)}</p>
            <p className="mt-4 text-sm text-white/50">{t('footer.groupBlurb')}</p>
          </div>
          <div className="text-sm">
            <div className="text-white/50">{t('footer.sharedLine')}</div>
            <a href={`tel:${(brand?.phone || '').replace(/\s/g, '')}`} className="mt-1 inline-block text-lg font-semibold">{brand?.phone}</a>
            <div className="mt-4 flex gap-4 text-sm">
              {brand?.social?.instagram ? <a href={brand.social.instagram} target="_blank" rel="noreferrer" className="text-white/70 hover:text-white">Instagram</a> : null}
              {brand?.social?.facebook ? <a href={brand.social.facebook} target="_blank" rel="noreferrer" className="text-white/70 hover:text-white">Facebook</a> : null}
            </div>
          </div>
          <div>
            <div className="text-sm text-white/50 mb-2">{t('footer.langLabel')}</div>
            <div className="flex flex-wrap gap-2 max-w-[240px]">
              {LOCALES.map((l) => (
                <button key={l.code} onClick={() => switchLocale(l.code)}
                  className={`rounded-full border px-3 py-1 text-xs transition-colors ${locale === l.code ? 'border-white bg-white text-[#16181A]' : 'border-white/25 text-white/70 hover:border-white/60'}`}>
                  {l.label}
                </button>
              ))}
            </div>
          </div>
        </div>
        <Separator className="my-8 bg-white/10" />
        <div className="text-xs text-white/40">{t('footer.rights', { year })}</div>
      </div>
    </footer>
  )
}

/* ------------------------------------------------------------------ group home */
function GroupHome({ ctx }) {
  const { t, locale, brand, branches, menuItems, go, geoBranch } = ctx
  const featured = menuItems.filter((i) => i.isFeatured)
  const wine = menuItems.filter((i) => i.categoryId === 'c-wine-bar')
  const servedBranchNames = (item) => branches.filter((b) => isServed(item, b.id)).map((b) => tc(b.translations?.name, locale).replace('Gusto ', ''))
  return (
    <div>
      {/* hero */}
      <section className="relative">
        <div className="absolute inset-0">
          <img src={HERO_IMG} alt="" className="h-full w-full object-cover" />
          <div className="absolute inset-0" style={{ background: `linear-gradient(180deg, rgba(22,24,26,.35), rgba(22,24,26,.85))` }} />
        </div>
        <div className="relative container flex min-h-[80vh] flex-col justify-end pb-16 pt-28 text-[#F2F3F0]">
          <div className="max-w-3xl">
            <div className="inline-flex items-center gap-2 rounded-full border border-white/25 px-3 py-1 text-xs backdrop-blur">
              <span className="h-2 w-2 rounded-full accent-bg retint" /> Ulaanbaatar · 3 branches
            </div>
            <h1 className="mt-5 font-display text-5xl leading-[1.05] md:text-7xl">{brand?.name}</h1>
            <p className="mt-4 font-display text-2xl md:text-3xl text-white/90">{tc(brand?.tagline, locale)}</p>
            <p className="mt-4 max-w-xl text-white/70">{tc(brand?.positioning, locale)}</p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Button size="lg" className="accent-fill retint hover:opacity-90" onClick={() => document.getElementById('pick')?.scrollIntoView({ behavior: 'smooth' })}>
                {t('act.chooseBranch')} <ArrowRight className="ml-1 h-4 w-4" />
              </Button>
              <Button size="lg" variant="outline" className="border-white/40 bg-white/5 text-white hover:bg-white/15" onClick={geoBranch}>
                <Navigation className="mr-1 h-4 w-4" /> {t('act.findNearest')}
              </Button>
            </div>
          </div>
        </div>
      </section>

      {/* live status strip */}
      <section className="border-b border-border bg-card">
        <div className="container py-6">
          <div className="grid gap-4 md:grid-cols-3">
            {branches.map((b) => (
              <button key={b.id} onClick={() => go(`/${locale}/${b.slug}`)} className="flex items-center justify-between rounded-lg border border-border bg-background px-4 py-3 text-left hover:border-foreground/30 transition-colors">
                <span className="flex items-center gap-3">
                  <span className="h-8 w-1 rounded-full" style={{ background: b.accent }} />
                  <span>
                    <span className="block font-semibold">{tc(b.translations?.name, locale).replace('Gusto ', '')}</span>
                    <LiveBadge branch={b} t={t} locale={locale} />
                  </span>
                </span>
                <ChevronRight className="h-4 w-4 text-muted-foreground" />
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* pick a branch */}
      <section id="pick" className="container py-16">
        <SectionTitle sub={t('home.pickSub')}>{t('home.pickTitle')}</SectionTitle>
        <div className="grid gap-6 md:grid-cols-3">
          {branches.map((b) => (
            <Card key={b.id} className="overflow-hidden border-t-4" style={{ borderTopColor: b.accent }}>
              <div className="aspect-[4/3] overflow-hidden">
                <img src={b.imageUrl} alt={tc(b.translations?.name, locale)} className="h-full w-full object-cover transition-transform duration-500 hover:scale-105" loading="lazy" />
              </div>
              <CardContent className="p-5">
                <div className="flex items-center justify-between">
                  <h3 className="font-display text-2xl">{tc(b.translations?.name, locale).replace('Gusto ', '')}</h3>
                  <Stars rating={b.googleRating} />
                </div>
                <div className="mt-1 text-xs uppercase tracking-wide text-muted-foreground">{t('role.' + b.roleKey)}</div>
                <div className="mt-3"><LiveBadge branch={b} t={t} locale={locale} /></div>
                <div className="mt-2 text-sm text-muted-foreground">
                  {b.priceRangeMin ? `${money(b.priceRangeMin, locale)}${b.priceRangeMax ? ' \u2013 ' + money(b.priceRangeMax, locale) : '+'}` : t('label.notReported')}
                </div>
                <div className="mt-4 flex gap-2">
                  <Button className="flex-1" style={{ background: b.accent, color: '#F2F3F0' }} onClick={() => go(`/${locale}/${b.slug}/menu`)}>{t('act.viewMenu')}</Button>
                  <Button variant="outline" onClick={() => go(`/${locale}/${b.slug}`)}>{t('act.viewBranch')}</Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      </section>

      {/* signatures */}
      <section className="bg-card border-y border-border">
        <div className="container py-16">
          <SectionTitle sub={t('home.signaturesSub')}>{t('home.signaturesTitle')}</SectionTitle>
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {featured.map((i) => (
              <div key={i.id} className="group overflow-hidden rounded-lg border border-border bg-background">
                <div className="aspect-[4/3] overflow-hidden">
                  <img src={i.imageUrl} alt={tc(i.translations?.name, locale)} className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105" loading="lazy" />
                </div>
                <div className="p-4">
                  <div className="flex items-center gap-2">
                    <h3 className="font-display text-xl">{tc(i.translations?.name, locale)}</h3>
                    {i.spicy ? <Flame className="h-4 w-4 text-red-600" /> : null}
                    {i.chefsPick ? <Award className="h-4 w-4 accent-text" /> : null}
                  </div>
                  <p className="mt-1 text-sm text-muted-foreground line-clamp-2">{tc(i.translations?.description, locale)}</p>
                  <div className="mt-3 flex flex-wrap items-center gap-1 text-xs text-muted-foreground">
                    <span className="mr-1">{t('label.servedAt')}:</span>
                    {branches.map((b) => isServed(i, b.id) ? (
                      <span key={b.id} className="inline-flex items-center gap-1 rounded-full bg-secondary px-2 py-0.5">
                        <span className="h-2 w-2 rounded-full" style={{ background: b.accent }} />
                        {tc(b.translations?.name, locale).replace('Gusto ', '')}
                      </span>
                    ) : null)}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* wine & bar */}
      <section className="relative">
        <div className="grid md:grid-cols-2">
          <div className="relative min-h-[320px]">
            <img src={WINE_IMG} alt="" className="absolute inset-0 h-full w-full object-cover" loading="lazy" />
          </div>
          <div className="bg-[#16181A] text-[#F2F3F0]">
            <div className="px-6 py-14 md:px-14">
              <h2 className="font-display text-3xl md:text-4xl">{t('home.wineTitle')}</h2>
              <div className="mt-3 h-[3px] w-16 accent-bg retint rounded-full" />
              <p className="mt-4 text-white/70 max-w-md">{t('home.wineSub')}</p>
              <div className="mt-8 space-y-4">
                {wine.map((i) => (
                  <div key={i.id} className="flex items-baseline">
                    <span className="font-display text-xl">{tc(i.translations?.name, locale)}</span>
                    <span className="leader" style={{ borderColor: 'rgba(255,255,255,.2)' }} />
                    <span className="tnum text-white/80">{t('label.from')} {money(i.basePrice, locale)}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* social proof */}
      <section className="container py-16">
        <SectionTitle sub={t('home.proofSub')}>{t('home.proofTitle')}</SectionTitle>
        <div className="grid gap-6 md:grid-cols-3">
          {branches.map((b) => (
            <div key={b.id} className="rounded-lg border border-border p-6 text-center">
              <div className="font-display text-5xl" style={{ color: b.accent }}>{b.googleRating?.toFixed(1)}</div>
              <div className="mt-2 flex justify-center gap-0.5">
                {[0, 1, 2, 3, 4].map((n) => <Star key={n} className={`h-4 w-4 ${n < Math.round(b.googleRating) ? 'fill-current' : 'opacity-25'}`} style={{ color: b.accent }} />)}
              </div>
              <div className="mt-2 text-sm text-muted-foreground">{t('label.reviews', { count: b.googleReviewCount })}</div>
              <div className="mt-1 font-medium">{tc(b.translations?.name, locale).replace('Gusto ', '')}</div>
            </div>
          ))}
        </div>
      </section>
    </div>
  )
}

/* ------------------------------------------------------------------ branches index */
function BranchesIndex({ ctx }) {
  const { t, locale, branches, go, geo, geoBranch } = ctx
  const withDist = branches.map((b) => ({ b, d: geo ? haversine(geo.lat, geo.lng, b.lat, b.lng) : null }))
  if (geo) withDist.sort((x, y) => (x.d || 0) - (y.d || 0))
  return (
    <div className="container py-14">
      <div className="flex items-end justify-between gap-4">
        <SectionTitle sub={t('branches.sub')}>{t('branches.title')}</SectionTitle>
        <Button variant="outline" onClick={geoBranch} className="mb-8 shrink-0"><Navigation className="mr-1 h-4 w-4" />{t('act.findNearest')}</Button>
      </div>
      <div className="grid gap-6 lg:grid-cols-3">
        {withDist.map(({ b, d }) => (
          <Card key={b.id} className="flex flex-col overflow-hidden border-t-4" style={{ borderTopColor: b.accent }}>
            <div className="aspect-[16/10] overflow-hidden">
              <img src={b.imageUrl} alt={tc(b.translations?.name, locale)} className="h-full w-full object-cover" loading="lazy" />
            </div>
            <CardContent className="flex flex-1 flex-col p-5">
              <div className="flex items-center justify-between">
                <h3 className="font-display text-2xl">{tc(b.translations?.name, locale).replace('Gusto ', '')}</h3>
                <Stars rating={b.googleRating} />
              </div>
              <div className="text-xs uppercase tracking-wide text-muted-foreground">{t('role.' + b.roleKey)}</div>
              <div className="mt-3 space-y-2 text-sm">
                <div className="flex justify-between"><span className="text-muted-foreground">{t('label.priceRange')}</span><span className="tnum">{b.priceRangeMin ? `${money(b.priceRangeMin, locale)}${b.priceRangeMax ? '\u2013' + money(b.priceRangeMax, locale) : '+'}` : t('label.notReported')}</span></div>
                <div className="flex justify-between"><span className="text-muted-foreground">{t('label.reviews', { count: b.googleReviewCount })}</span><span>{b.googleRating?.toFixed(1)} ★</span></div>
                <div className="flex justify-between"><span className="text-muted-foreground">{t('label.today')}</span><LiveBadge branch={b} t={t} locale={locale} /></div>
                {d != null ? <div className="flex justify-between"><span className="text-muted-foreground">{t('act.findNearest')}</span><span>{t('label.distanceAway', { km: d.toFixed(1) })}</span></div> : null}
              </div>
              <div className="mt-3 flex items-start gap-2 text-sm text-muted-foreground">
                <MapPin className="mt-0.5 h-4 w-4 shrink-0" /><span>{tc(b.translations?.address, locale)}</span>
              </div>
              <div className="mt-auto flex gap-2 pt-5">
                <Button variant="outline" className="flex-1" asChild>
                  <a href={`https://www.google.com/maps/dir/?api=1&destination=${b.lat},${b.lng}`} target="_blank" rel="noreferrer"><Navigation className="mr-1 h-4 w-4" />{t('act.directions')}</a>
                </Button>
                <Button className="flex-1" style={{ background: b.accent, color: '#F2F3F0' }} onClick={() => go(`/${locale}/${b.slug}/menu`)}>{t('act.viewMenu')}</Button>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  )
}

/* ------------------------------------------------------------------ gallery */
function Gallery({ images, locale, t }) {
  const [active, setActive] = useState(null)
  if (!images?.length) return null
  return (
    <div>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
        {images.map((g) => (
          <button key={g.id} onClick={() => setActive(g)} className="group aspect-square overflow-hidden rounded-lg">
            <img src={g.url} alt={tc(g.translations?.alt, locale)} className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105" loading="lazy" />
          </button>
        ))}
      </div>
      <Dialog open={!!active} onOpenChange={(o) => !o && setActive(null)}>
        <DialogContent className="max-w-3xl p-0 overflow-hidden">
          {active ? <img src={active.url} alt={tc(active.translations?.alt, locale)} className="w-full" /> : null}
          {active ? <div className="p-4 text-sm text-muted-foreground">{tc(active.translations?.alt, locale)}</div> : null}
        </DialogContent>
      </Dialog>
    </div>
  )
}

/* ------------------------------------------------------------------ branch home */
function BranchHome({ ctx, branch }) {
  const { t, locale, menuItems, go } = ctx
  if (!branch) return <NotFound ctx={ctx} />
  const featured = menuItems.filter((i) => i.isFeatured && isServed(i, branch.id))
  const dir = `https://www.google.com/maps/dir/?api=1&destination=${branch.lat},${branch.lng}`
  const days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
  const dayNames = { mn: ['Ня', 'Да', 'Мя', 'Лх', 'Пү', 'Ба', 'Бя'], en: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] }
  const dn = dayNames[locale] || dayNames.en
  return (
    <div>
      <section className="relative">
        <div className="absolute inset-0">
          <img src={branch.imageUrl} alt="" className="h-full w-full object-cover" />
          <div className="absolute inset-0" style={{ background: `linear-gradient(180deg, ${hexToRgba(branch.accent, .25)}, rgba(22,24,26,.85))` }} />
        </div>
        <div className="relative container flex min-h-[56vh] flex-col justify-end pb-12 pt-24 text-[#F2F3F0]">
          <div className="text-xs uppercase tracking-widest text-white/70">{t('role.' + branch.roleKey)}</div>
          <h1 className="mt-2 font-display text-5xl md:text-6xl">{tc(branch.translations?.name, locale)}</h1>
          <div className="mt-4 flex flex-wrap items-center gap-4">
            <span className="rounded-full bg-white/10 px-3 py-1.5 backdrop-blur"><LiveBadge branch={branch} t={t} locale={locale} size="lg" /></span>
            <span className="inline-flex items-center gap-1"><Star className="h-4 w-4 fill-current" />{branch.googleRating?.toFixed(1)} <span className="text-white/60">· {t('label.reviews', { count: branch.googleReviewCount })}</span></span>
          </div>
          <div className="mt-6 flex flex-wrap gap-3">
            <Button className="accent-fill retint" onClick={() => go(`/${locale}/${branch.slug}/menu`)}>{t('act.viewMenu')}</Button>
            <Button variant="outline" className="border-white/40 bg-white/5 text-white hover:bg-white/15" onClick={() => go(`/${locale}/${branch.slug}/reserve`)}>{t('act.reserveNow')}</Button>
            <Button variant="outline" className="border-white/40 bg-white/5 text-white hover:bg-white/15" asChild><a href={`tel:${branch.phone.replace(/\s/g, '')}`}><Phone className="mr-1 h-4 w-4" />{t('act.callNow')}</a></Button>
          </div>
        </div>
      </section>

      <section className="container py-14">
        <div className="grid gap-10 lg:grid-cols-2">
          <div>
            <SectionTitle>{t('branchhome.findUs')}</SectionTitle>
            <div className="flex items-start gap-3"><MapPin className="mt-1 h-5 w-5 accent-text" /><div><div className="font-medium">{tc(branch.translations?.address, locale)}</div><div className="text-sm text-muted-foreground">{tc(branch.translations?.directionsNote, locale)}</div></div></div>
            <div className="mt-4 flex items-center gap-3"><Phone className="h-5 w-5 accent-text" /><a href={`tel:${branch.phone.replace(/\s/g, '')}`} className="font-medium">{branch.phone}</a></div>
            <div className="mt-5 overflow-hidden rounded-lg border border-border">
              <iframe title="map" src={`https://www.google.com/maps?q=${branch.lat},${branch.lng}&z=15&output=embed`} className="h-64 w-full" loading="lazy" />
            </div>
            <div className="mt-4"><Button variant="outline" asChild><a href={dir} target="_blank" rel="noreferrer"><Navigation className="mr-1 h-4 w-4" />{t('act.directions')}</a></Button></div>
          </div>
          <div>
            <SectionTitle>{t('branchhome.hoursTitle')}</SectionTitle>
            {branch.openingHours?.length ? (
              <div className="rounded-lg border border-border">
                {[1, 2, 3, 4, 5, 6, 0].map((wd) => {
                  const h = branch.openingHours.find((x) => x.weekday === wd)
                  return (
                    <div key={wd} className="flex items-center justify-between border-b border-border px-4 py-2.5 text-sm last:border-0">
                      <span className="font-medium">{dn[wd]}</span>
                      <span className="tnum text-muted-foreground">{h?.opensAt ? `${fmtTime(h.opensAt, locale)} \u2013 ${h.closesAt ? fmtTime(h.closesAt, locale) : t('label.needsConfirmation')}` : t('status.hoursNotConfirmed')}</span>
                    </div>
                  )
                })}
              </div>
            ) : (
              <div className="rounded-lg border border-dashed border-border p-6 text-sm text-muted-foreground">{t('status.hoursNotConfirmed')}</div>
            )}
          </div>
        </div>
      </section>

      {featured.length ? (
        <section className="bg-card border-y border-border"><div className="container py-14">
          <SectionTitle>{t('branchhome.featured')}</SectionTitle>
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {featured.map((i) => (
              <div key={i.id} className="overflow-hidden rounded-lg border border-border bg-background">
                <div className="aspect-[4/3] overflow-hidden"><img src={i.imageUrl} alt={tc(i.translations?.name, locale)} className="h-full w-full object-cover" loading="lazy" /></div>
                <div className="flex items-baseline p-4">
                  <span className="font-display text-lg">{tc(i.translations?.name, locale)}</span>
                  <span className="leader" />
                  <span className="tnum font-semibold">{money(itemPrice(i, branch.id), locale)}</span>
                </div>
              </div>
            ))}
          </div>
        </div></section>
      ) : null}

      {branch.gallery?.length ? (
        <section className="container py-14"><SectionTitle>{t('branchhome.gallery')}</SectionTitle><Gallery images={branch.gallery} locale={locale} t={t} /></section>
      ) : null}

      {branch.testimonials?.length ? (
        <section className="bg-card border-t border-border"><div className="container py-14">
          <SectionTitle>{t('branchhome.reviews')}</SectionTitle>
          <div className="grid gap-6 md:grid-cols-2">
            {branch.testimonials.map((r) => (
              <div key={r.id} className="rounded-lg border border-border bg-background p-6">
                <div className="flex gap-0.5">{[0, 1, 2, 3, 4].map((n) => <Star key={n} className={`h-4 w-4 ${n < r.rating ? 'fill-current accent-text' : 'opacity-25'}`} />)}</div>
                <p className="mt-3 text-lg">“{tc(r.translations?.body, locale)}”</p>
                <div className="mt-3 text-sm text-muted-foreground">{r.author} · {r.source}</div>
              </div>
            ))}
          </div>
        </div></section>
      ) : null}
    </div>
  )
}

/* ------------------------------------------------------------------ menu */
function MenuView({ ctx, branch }) {
  const { t, locale, categories, menuItems } = ctx
  const [query, setQuery] = useState('')
  const [diet, setDiet] = useState({})
  const [compare, setCompare] = useState(false)
  if (!branch) return <NotFound ctx={ctx} />

  const toggleDiet = (k) => setDiet((d) => ({ ...d, [k]: !d[k] }))
  const dietKeys = ['vegetarian', 'glutenFree', 'spicy', 'chefsPick']
  const passes = (i) => {
    const name = tc(i.translations?.name, locale).toLowerCase()
    const desc = tc(i.translations?.description, locale).toLowerCase()
    if (query && !(name.includes(query.toLowerCase()) || desc.includes(query.toLowerCase()))) return false
    if (diet.vegetarian && !(i.tags || []).includes('vegetarian')) return false
    if (diet.glutenFree && !(i.tags || []).includes('gluten-free')) return false
    if (diet.spicy && !i.spicy) return false
    if (diet.chefsPick && !i.chefsPick) return false
    return true
  }
  const cats = categories.map((c) => ({
    cat: c,
    items: menuItems.filter((i) => i.categoryId === c.id && isServed(i, branch.id) && passes(i)),
  })).filter((g) => g.items.length)
  const totalShown = cats.reduce((n, g) => n + g.items.length, 0)

  return (
    <div className="container py-10">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-4xl">{t('menu.title')}</h1>
          <p className="mt-1 text-muted-foreground">{t('menu.sub')}</p>
          <div className="mt-2 inline-flex items-center gap-2 text-sm"><span className="h-2.5 w-2.5 rounded-full accent-bg retint" /><span className="text-muted-foreground">{t('show.current')}:</span> <span className="font-semibold">{tc(branch.translations?.name, locale)}</span></div>
        </div>
        <Button variant={compare ? 'default' : 'outline'} onClick={() => setCompare((c) => !c)} className={compare ? 'accent-fill retint' : ''}>
          {compare ? t('act.compareOff') : t('act.compareOn')}
        </Button>
      </div>

      {/* filters */}
      <div className="sticky top-16 z-20 -mx-2 mt-5 border-b border-border bg-background/90 px-2 py-3 backdrop-blur">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative w-full max-w-xs">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t('label.search')} className="pl-9" />
          </div>
          {dietKeys.map((k) => (
            <button key={k} onClick={() => toggleDiet(k)}
              className={`inline-flex items-center gap-1 rounded-full border px-3 py-1.5 text-xs font-medium transition-colors ${diet[k] ? 'accent-fill retint border-transparent' : 'border-border hover:bg-secondary'}`}>
              {k === 'vegetarian' ? <Leaf className="h-3 w-3" /> : k === 'glutenFree' ? <Wheat className="h-3 w-3" /> : k === 'spicy' ? <Flame className="h-3 w-3" /> : <Award className="h-3 w-3" />}
              {t('label.' + k)}
            </button>
          ))}
          {(query || Object.values(diet).some(Boolean)) ? (
            <button onClick={() => { setQuery(''); setDiet({}) }} className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"><X className="h-3 w-3" />{t('act.clearFilters')}</button>
          ) : null}
        </div>
        {compare ? (
          <div className="mt-2 flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
            {ctx.branches.map((b) => <span key={b.id} className="inline-flex items-center gap-1"><span className="h-2 w-2 rounded-full" style={{ background: b.accent }} />{tc(b.translations?.name, locale).replace('Gusto ', '')}</span>)}
          </div>
        ) : null}
      </div>

      {totalShown === 0 ? (
        <div className="py-24 text-center text-muted-foreground">{t('label.noResults')}</div>
      ) : (
        <div className="mt-8 space-y-14">
          {cats.map(({ cat, items }) => (
            <section key={cat.id}>
              <div className="mb-5 flex items-center gap-3">
                <h2 className="font-display text-2xl">{tc(cat.translations?.name, locale)}</h2>
                <span className="text-[11px] uppercase tracking-widest text-muted-foreground">{cat.section === 'mongolian' ? t('menu.mongolianSection') : cat.section === 'bar' ? t('home.wineTitle') : t('menu.italianSection')}</span>
              </div>
              <div className="grid gap-x-14 gap-y-7 lg:grid-cols-2">
                {items.map((i) => {
                  const avail = isAvailable(i, branch.id)
                  return (
                    <div key={i.id} className={`flex gap-4 ${avail ? '' : 'opacity-55'}`}>
                      {i.imageUrl ? (
                        <img src={i.imageUrl} alt={tc(i.translations?.name, locale)} loading="lazy" className="mt-1 h-16 w-16 shrink-0 rounded-lg object-cover" />
                      ) : (
                        <div className="mt-1 h-16 w-16 shrink-0 rounded-lg bg-muted" />
                      )}
                      <div className="min-w-0 flex-1">
                      <div className="flex items-baseline">
                        <span className="font-display text-lg">{tc(i.translations?.name, locale)}</span>
                        {i.spicy ? <Flame className="ml-2 h-4 w-4 shrink-0 text-red-600" /> : null}
                        {i.chefsPick ? <Award className="ml-1 h-4 w-4 shrink-0 accent-text" /> : null}
                        <span className="leader" />
                        <span className="tnum font-semibold">{money(itemPrice(i, branch.id), locale)}</span>
                      </div>
                      <p className="mt-1 text-sm text-muted-foreground">{tc(i.translations?.description, locale)}</p>
                      <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                        {(i.tags || []).includes('vegetarian') ? <Tag icon={Leaf}>{t('label.vegetarian')}</Tag> : null}
                        {(i.tags || []).includes('gluten-free') ? <Tag icon={Wheat}>{t('label.glutenFree')}</Tag> : null}
                        {!avail ? <span className="rounded-full bg-destructive/10 px-2 py-0.5 text-[11px] font-semibold text-destructive">{t('label.unavailableToday')}</span> : null}
                      </div>
                      {compare ? (
                        <div className="mt-2 flex flex-wrap gap-2">
                          {ctx.branches.map((b) => (
                            <span key={b.id} className="inline-flex items-center gap-1 rounded-md border border-border px-2 py-0.5 text-xs">
                              <span className="h-2 w-2 rounded-full" style={{ background: b.accent }} />
                              <span className="tnum">{isServed(i, b.id) ? money(itemPrice(i, b.id), locale) : '\u2014'}</span>
                            </span>
                          ))}
                        </div>
                      ) : null}
                      </div>
                    </div>
                  )
                })}
              </div>
            </section>
          ))}
          <p className="pt-4 text-xs text-muted-foreground">{t('menu.allergenNote')}</p>
        </div>
      )}
    </div>
  )
}

/* ------------------------------------------------------------------ reserve */
function ReserveView({ ctx, branch }) {
  const { t, locale, branches } = ctx
  const [form, setForm] = useState({ branchId: branch?.id, name: '', phone: '', partySize: '2', date: '', time: '', occasion: 'none', notes: '', guestLocale: locale })
  const [submitting, setSubmitting] = useState(false)
  const [done, setDone] = useState(null)
  useEffect(() => { setForm((f) => ({ ...f, branchId: branch?.id, guestLocale: locale })) }, [branch?.id, locale])
  if (!branch) return <NotFound ctx={ctx} />
  const chosen = branches.find((b) => b.id === form.branchId) || branch
  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }))

  const submit = async (e) => {
    e.preventDefault()
    if (!form.name || !form.phone || !form.date || !form.time) { toast.error(t('err.missing')); return }
    setSubmitting(true)
    try {
      const res = await fetch('/api/reservations', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(form) })
      const data = await res.json()
      if (!res.ok) {
        const map = { MISSING_FIELDS: 'err.missing', PAST_TIME: 'err.past', BEFORE_OPEN: 'err.beforeOpen', AFTER_CLOSE: 'err.afterClose', CLOSED_DAY: 'err.closedDay' }
        toast.error(t(map[data.error] || 'err.generic'))
      } else {
        setDone(data)
        // Сервер талаас мэйл явуулж чадаагүй бол (Cloudflare challenge гэх мэт)
        // browser-аасаа дахин оролдоно. Access key нь Web3Forms-ийн зохиомжоор
        // нээлттэй байхаар хийгдсэн тул клиентэд байх нь аюулгүй.
        if (!data.notified && data.notify && WEB3FORMS_KEY) {
          fetch('https://api.web3forms.com/submit', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
            body: JSON.stringify({ access_key: WEB3FORMS_KEY, ...data.notify }),
          }).catch(() => {})
        }
      }
    } catch (err) { toast.error(t('err.generic')) }
    setSubmitting(false)
  }

  if (done) {
    return (
      <div className="container flex min-h-[60vh] items-center justify-center py-16">
        <div className="w-full max-w-md rounded-xl border border-border bg-card p-8 text-center">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full accent-fill retint"><Check className="h-7 w-7" /></div>
          <h1 className="mt-5 font-display text-3xl">{t('reserve.requestedTitle')}</h1>
          <p className="mt-3 text-muted-foreground">{t('reserve.requestedBody')}</p>
          <div className="mt-4 rounded-lg bg-secondary p-4 text-sm">
            <div className="font-semibold">{tc(chosen.translations?.name, locale)}</div>
            <div className="text-muted-foreground">{form.date} · {form.time} · {form.partySize} {t('reserve.people')}</div>
          </div>
          <div className="mt-6 flex flex-col gap-2">
            <Button asChild className="accent-fill retint"><a href={`tel:${(done.phone || chosen.phone).replace(/\s/g, '')}`}><Phone className="mr-1 h-4 w-4" />{t('reserve.callAlt')} · {done.phone || chosen.phone}</a></Button>
            <Button variant="outline" onClick={() => setDone(null)}>{t('reserve.newBooking')}</Button>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="container max-w-2xl py-12">
      <h1 className="font-display text-4xl">{t('reserve.title', { branch: tc(chosen.translations?.name, locale) })}</h1>
      <p className="mt-2 text-muted-foreground">{t('reserve.requestedBody')}</p>
      <form onSubmit={submit} className="mt-8 grid gap-5">
        <div className="grid gap-2">
          <Label>{t('reserve.branch')}</Label>
          <Select value={form.branchId} onValueChange={(v) => set('branchId', v)}>
            <SelectTrigger><SelectValue /></SelectTrigger>
            <SelectContent>{branches.map((b) => <SelectItem key={b.id} value={b.id}><span className="inline-flex items-center gap-2"><span className="h-2.5 w-2.5 rounded-full" style={{ background: b.accent }} />{tc(b.translations?.name, locale)}</span></SelectItem>)}</SelectContent>
          </Select>
        </div>
        <div className="grid gap-5 sm:grid-cols-2">
          <div className="grid gap-2"><Label>{t('reserve.name')}</Label><Input value={form.name} onChange={(e) => set('name', e.target.value)} required /></div>
          <div className="grid gap-2"><Label>{t('reserve.phone')}</Label><Input value={form.phone} onChange={(e) => set('phone', e.target.value)} inputMode="tel" required /></div>
        </div>
        <div className="grid gap-5 sm:grid-cols-3">
          <div className="grid gap-2"><Label>{t('reserve.date')}</Label><Input type="date" value={form.date} onChange={(e) => set('date', e.target.value)} required /></div>
          <div className="grid gap-2"><Label>{t('reserve.time')}</Label><Input type="time" value={form.time} onChange={(e) => set('time', e.target.value)} required /></div>
          <div className="grid gap-2"><Label>{t('reserve.partySize')}</Label>
            <Select value={form.partySize} onValueChange={(v) => set('partySize', v)}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>{Array.from({ length: 12 }, (_, n) => n + 1).map((n) => <SelectItem key={n} value={String(n)}>{n} {t('reserve.people')}</SelectItem>)}</SelectContent>
            </Select>
          </div>
        </div>
        <div className="grid gap-5 sm:grid-cols-2">
          <div className="grid gap-2"><Label>{t('reserve.occasion')}</Label>
            <Select value={form.occasion} onValueChange={(v) => set('occasion', v)}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>{['none', 'birthday', 'anniversary', 'business', 'date', 'celebration'].map((o) => <SelectItem key={o} value={o}>{t('occasion.' + o)}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          <div className="grid gap-2"><Label>{t('reserve.language')}</Label>
            <Select value={form.guestLocale} onValueChange={(v) => set('guestLocale', v)}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>{LOCALES.map((l) => <SelectItem key={l.code} value={l.code}>{l.label}</SelectItem>)}</SelectContent>
            </Select>
          </div>
        </div>
        <div className="grid gap-2"><Label>{t('reserve.notes')}</Label><Textarea value={form.notes} onChange={(e) => set('notes', e.target.value)} placeholder={t('reserve.notesPlaceholder')} rows={3} /></div>
        <Button type="submit" disabled={submitting} className="accent-fill retint h-11 text-base">
          <CalendarCheck className="mr-1 h-5 w-5" />{t('reserve.submit', { branch: tc(chosen.translations?.name, locale) })}
        </Button>
      </form>
    </div>
  )
}

/* ------------------------------------------------------------------ static pages */
function About({ ctx }) {
  const { t } = ctx
  return (
    <div className="container max-w-2xl py-16">
      <SectionTitle>{t('about.title')}</SectionTitle>
      <p className="text-lg leading-relaxed">{t('about.body1')}</p>
      <p className="mt-4 text-lg leading-relaxed text-muted-foreground">{t('about.body2')}</p>
    </div>
  )
}
function Contact({ ctx }) {
  const { t, locale, branches } = ctx
  return (
    <div className="container py-16">
      <SectionTitle sub={t('contact.sub')}>{t('contact.title')}</SectionTitle>
      <div className="grid gap-6 md:grid-cols-3">
        {branches.map((b) => (
          <div key={b.id} className="rounded-lg border border-border p-6" style={{ borderTopColor: b.accent, borderTopWidth: 4 }}>
            <h3 className="font-display text-2xl">{tc(b.translations?.name, locale)}</h3>
            <div className="mt-3 flex items-start gap-2 text-sm"><MapPin className="mt-0.5 h-4 w-4 accent-text" /><span>{tc(b.translations?.address, locale)}</span></div>
            <a href={`tel:${b.phone.replace(/\s/g, '')}`} className="mt-2 flex items-center gap-2 text-sm"><Phone className="h-4 w-4 accent-text" />{b.phone}</a>
            <div className="mt-3"><LiveBadge branch={b} t={t} locale={locale} /></div>
            {b.needsVerification ? <div className="mt-3 text-xs text-muted-foreground">{t('contact.verifyNote')}</div> : null}
          </div>
        ))}
      </div>
    </div>
  )
}
function NotFound({ ctx }) {
  const { t, locale, go } = ctx
  return (
    <div className="container flex min-h-[50vh] flex-col items-center justify-center py-16 text-center">
      <div className="font-display text-6xl">404</div>
      <Button className="mt-6 accent-fill retint" onClick={() => go(`/${locale}`)}>{t('act.backHome')}</Button>
    </div>
  )
}

/* ------------------------------------------------------------------ App */
function App() {
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [path, setPath] = useState('/')
  const [contextBranch, setContextBranch] = useState(null)
  const [geo, setGeo] = useState(null)
  const [, setTick] = useState(0)

  useEffect(() => {
    fetch('/api/bootstrap').then((r) => r.json()).then((d) => { setData(d); setLoading(false) }).catch(() => setLoading(false))
    const p = window.location.pathname
    const parsed = parsePath(p)
    const cb = document.cookie.match(/(?:^|; )branch=([^;]+)/); if (cb) setContextBranch(cb[1])
    if (!parsed.locale) {
      const cm = document.cookie.match(/(?:^|; )locale=([^;]+)/)
      let loc = cm && LOCALE_CODES.includes(cm[1]) ? cm[1] : null
      if (!loc) { const navs = navigator.languages || [navigator.language || 'mn']; for (const n of navs) { const c = (n || '').slice(0, 2).toLowerCase(); if (LOCALE_CODES.includes(c)) { loc = c; break } } }
      loc = loc || 'mn'
      const np = `/${loc}${p === '/' ? '' : p}`
      window.history.replaceState({}, '', np)
      setPath(np)
    } else { setPath(p) }
    const onPop = () => setPath(window.location.pathname)
    window.addEventListener('popstate', onPop)
    const iv = setInterval(() => setTick((t) => t + 1), 30000)
    return () => { window.removeEventListener('popstate', onPop); clearInterval(iv) }
  }, [])

  const parsed = parsePath(path)
  const locale = parsed.locale || 'mn'
  const t = useMemo(() => makeT(locale), [locale])
  const branches = (data && data.branches) || []
  const brand = data && data.brand
  const categories = (data && data.categories) || []
  const menuItems = (data && data.menuItems) || []
  const defaultBranch = branches.find((b) => b.isDefault) || branches[0]
  const currentSlug = parsed.branch || contextBranch || (defaultBranch && defaultBranch.slug)
  const branch = branches.find((b) => b.slug === currentSlug) || defaultBranch
  const accent = (branch && branch.accent) || '#2F5D4B'

  useEffect(() => { document.documentElement.lang = locale; document.documentElement.setAttribute('data-locale', locale) }, [locale])
  useEffect(() => {
    const r = document.documentElement
    r.style.setProperty('--accent-color', accent)
    r.style.setProperty('--accent-contrast', '#F2F3F0')
    r.style.setProperty('--accent-soft', hexToRgba(accent, 0.1))
  }, [accent])

  const go = useCallback((to) => { window.history.pushState({}, '', to); setPath(to); window.scrollTo(0, 0) }, [])
  const switchLocale = (loc) => {
    setCookie('locale', loc)
    const parts = path.split('/').filter(Boolean)
    if (LOCALE_CODES.includes(parts[0])) parts[0] = loc; else parts.unshift(loc)
    go('/' + parts.join('/'))
  }
  const switchBranch = (slug) => {
    setCookie('branch', slug); setContextBranch(slug)
    if (parsed.branch) go(`/${locale}/${slug}${parsed.sub ? '/' + parsed.sub : ''}`)
  }
  const navTo = (v) => {
    if (v === 'home') go(`/${locale}`)
    else if (v === 'branches') go(`/${locale}/branches`)
    else if (v === 'about') go(`/${locale}/about`)
    else if (v === 'contact') go(`/${locale}/contact`)
    else if (v === 'menu') go(`/${locale}/${currentSlug}/menu`)
    else if (v === 'reserve') go(`/${locale}/${currentSlug}/reserve`)
  }
  const geoBranch = () => {
    if (!navigator.geolocation) { toast.error('Geolocation not available'); return }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const g = { lat: pos.coords.latitude, lng: pos.coords.longitude }
        setGeo(g)
        let best = null, bd = Infinity
        branches.forEach((b) => { const d = haversine(g.lat, g.lng, b.lat, b.lng); if (d < bd) { bd = d; best = b } })
        if (best) { toast.success(`${tc(best.translations?.name, locale)} · ${bd.toFixed(1)} km`); go(`/${locale}/branches`) }
      },
      () => toast.error('Location permission denied'),
      { timeout: 8000 }
    )
  }

  const ctx = { t, locale, brand, branch, branches, categories, menuItems, go, navTo, switchBranch, geo, geoBranch }

  if (loading || !data) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background">
        <div className="flex flex-col items-center gap-3">
          <span className="h-8 w-2 rounded-full accent-bg retint animate-pulse" />
          <span className="font-display text-2xl">Gusto</span>
        </div>
      </div>
    )
  }

  let page
  if (parsed.view === 'home') page = <GroupHome ctx={ctx} />
  else if (parsed.view === 'branches') page = <BranchesIndex ctx={ctx} />
  else if (parsed.view === 'about') page = <About ctx={ctx} />
  else if (parsed.view === 'contact') page = <Contact ctx={ctx} />
  else if (parsed.view === 'menu') page = <MenuView ctx={ctx} branch={branches.find((b) => b.slug === parsed.branch)} />
  else if (parsed.view === 'reserve') page = <ReserveView ctx={ctx} branch={branches.find((b) => b.slug === parsed.branch)} />
  else if (parsed.view === 'branch-home') page = <BranchHome ctx={ctx} branch={branches.find((b) => b.slug === parsed.branch)} />
  else page = <NotFound ctx={ctx} />

  return (
    <div className="min-h-screen bg-background text-foreground">
      <Header t={t} locale={locale} brand={brand} branch={branch} branches={branches} switchLocale={switchLocale} switchBranch={switchBranch} navTo={navTo} view={parsed.view} />
      {page}
      <Footer t={t} locale={locale} brand={brand} switchLocale={switchLocale} />
      <Toaster position="top-center" richColors />
    </div>
  )
}

export default App
