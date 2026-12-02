# VoiceBox — Low-Fidelity Wireframes (M1)

## Landing (public)
```
┌──────────────────────────────────────────────────────┐
│ [logo] VoiceBox                            Log in    │
├──────────────────────────────────────────────────────┤
│  ┌──────────────── HERO (gradient) ───────────────┐  │
│  │  Your voice matters. Your identity stays hidden│  │
│  │  [Create account] [Log in] [Track a complaint] │  │
│  └────────────────────────────────────────────────┘  │
│  ┌──────────┐  ┌──────────┐  ┌──────────┐           │
│  │ feature  │  │ feature  │  │ feature  │           │
│  └──────────┘  └──────────┘  └──────────┘           │
└──────────────────────────────────────────────────────┘
```

## Student — Give Feedback
```
┌──────────────────────────────────────────────────────┐
│ VoiceBox | Give Feedback · My Complaints · Track     │
├──────────────────────────────────────────────────────┤
│ Give feedback                                        │
│ ┌─ card ──────────────────────────────────────────┐  │
│ │ [Course ▼]              [Lecturer ▼]            │  │
│ │ Overall ★★★★★        Speed ★★★★★                │  │
│ │ Clarity ★★★★★        Interaction ★★★★★          │  │
│ │ Organization ★★★★★                              │  │
│ │ Comment [............................]          │  │
│ │ [ Submit anonymously ]                          │  │
│ └─────────────────────────────────────────────────┘  │
└──────────────────────────────────────────────────────┘
```

## Student — Complaints
```
┌ New complaint card ────────┐ ┌ History ─────────────┐
│ Category [▼]               │ │ subject       status │
│ Subject [....]             │ │ subject       status │
│ Body [textarea]            │ │                      │
│ Course [▼]  Lecturer [▼]   │ │ Save the tracking    │
│ Evidence [file]            │ │ code to read replies │
│ [ Submit to the dean ]     │ │                      │
└────────────────────────────┘ └──────────────────────┘
  success → ┌ VB-XXXXXXXX (shown once) [Track it now] ┐
```

## Lecturer — Dashboard
```
┌ [Responses] [Overall avg] [Courses] [Top issue] ────┐
├─ Bar: avg per category ──┬─ Line: per semester ─────┤
│                          │                          │
├─ Table: per course ──────┼─ Most-mentioned issues ──┤
├─ Comments (filters: course, semester · pager) ──────┤
│ ★★★★ CS301 · comment ...                            │
└──────────────────────────────────────────────────────┘
```

## Dean — Inbox
```
┌ [Pie: by category] [Line: per week] [Bars: lecturers] ┐
├─ Inbox (filters: status, category) ───────────────────┤
│ subject | category | lecturer | status | filed | Open │
├─ Selected complaint → body + [reply textarea] ────────┤
│ [status ▼] [ Send reply & notify student ]            │
└───────────────────────────────────────────────────────┘
```

## Admin
```
┌ [Add course] [Create account] [Assign lecturer] ──────┐
├─ Courses table ───────────────────────────────────────┤
├─ Accounts table (role chips, delete) ─────────────────┤
└───────────────────────────────────────────────────────┘
```

Responsive: 3-col grids → 2-col at ≤900px → 1-col at ≤600px; nav collapses to wrapped pills.
