# Agent Catalog Focus — Design

**Date:** 2026-08-20
**Status:** awaiting review
**Scope:** `Backend/data/agents.js` and a new `Backend/data/prototypeAgents.js`. No engine changes.

## Goal

Cut the shipped catalog from 208 agents to ~100 and 81 Sparks to ~40, selecting for
correctness rather than coverage. Everything with a salvageable concept is parked in a
file nothing imports, so it can be repaired and shipped in a later release.

## Selection bar

An agent ships only if it clears all four:

1. **Self-starting** — a cron or genuine inbound trigger. `webhook`/`form_submit` fire
   only through the generic per-instance route, which means the user must wire up a POST
   by hand. 84 agents currently depend on that.
2. **Fan-out correct** — if it touches a list, it has a `loop` node. 68 agents load a
   collection and then act on exactly one item.
3. **Nodes match their labels** — no `crm` node labelled "Match Buyer Criteria". The CRM
   node writes contacts; it does not query, match, filter, or score. 50 agents do this.
4. **Description matches the workflow** — no promising Slack without a Slack node. 11 do.

Scoring (0–12) is mechanical: +3 self-starting trigger, +2 has conditions, +2 has a loop,
+2 no fan-out bug, +1 no mislabelled node, +1 sane node count (5–9), +1 ≤2 required
bindings. It ranks and catches defects. It does **not** judge commercial value — the final
cut is editorial.

## Outcome

| Bucket | Count | Destination |
|---|---|---|
| **Live** | 100 | `agents.js` — repaired, shipped |
| **Prototype** | 90 | `prototypeAgents.js` — good concept, needs work, imported by nothing |
| **Cut** | 18 | deleted; recoverable from git |

### Coverage against the ten target niches

Categories are **not** being rewritten. `category` describes what an agent does; the niche
describes who it serves. Below is coverage, derived — not stored on the agent.

| Niche | Live agents |
|---|---|
| SMB / Operations | 32 |
| Finance | 12 |
| Sales / Lead Gen | 11 |
| Real Estate | 11 |
| Founders / Startups | 10 |
| E-commerce | 9 |
| Marketing / Content | 8 |
| Recruiting / HR | 4 |
| Agencies / Freelancers | 3 |

### Category consolidation

Six categories fall to 1–2 agents after the cut and are folded into their nearest sibling.
21 categories become 15. No other `category` value changes.

| Dissolved | Folded into |
|---|---|
| Accounting | Finance |
| Research | Strategy |
| Consulting | Operations |
| Analytics | Strategy |
| Scheduling | Operations |
| Legal | Operations |

Five categories are dissolved outright — every member falls below the bar: **Fitness (4),
Insurance (4), Healthcare (3), Engineering (1), Construction (1)**.

Final live distribution:

| Category | Agents |
|---|---|
| Strategy | 12 |
| Sales | 11 |
| Operations | 11 |
| Real Estate | 11 |
| Finance | 10 |
| E-Commerce | 9 |
| Trades | 6 |
| Marketing | 5 |
| Productivity | 5 |
| Reputation | 4 |
| HR | 4 |
| Communication | 3 |
| Support | 3 |
| Content | 3 |
| CX | 3 |

## Repair work

43 of the 100 live agents ship only after repair:

| Defect | Agents |
|---|---|
| Missing `loop` node (fan-out) | 16 |
| Load node labelled as if it computes | 22 |
| No self-starting trigger | 14 |

Real Estate carries the heaviest load: 11 slots, only 1 agent scoring ≥8, and the worst
concentration of both bugs. Per your call these get rewritten rather than under-filled.

## Sparks: 81 → ~40

A Spark is valid only if every `agentId` resolves to a live agent.

- **10** survive fully intact.
- **26** are salvageable by dropping parked members (each retains ≥3).
- **45** are dead (fewer than 3 live members) and get removed.
- **~4 new** bundles composed from the live 100 to reach 40.

## Live catalog

#### Strategy (12)

| Agent | Score | Repair needed |
|---|---|---|
| Competitor Monitor | 10/12 | — |
| Competitor Price Intelligence | 10/12 | — |
| Pricing Strategy Optimizer | 10/12 | — |
| Social Media Analytics Report | 8/12 | — |
| Industry Trend Radar | 8/12 | — |
| Market Intelligence Team (Multi-Agent) | 8/12 | — |
| Revenue Forecast Agent | 8/12 | — |
| Daily Tech Briefing | 8/12 | — |
| Spreadsheet Data Analyst | 7/12 | relabel load node |
| Business Health Dashboard | 7/12 | relabel load node |
| OKR Progress Tracker | 7/12 | relabel load node |
| Strategic Weekly Brief | 7/12 | relabel load node |

#### Sales (11)

| Agent | Score | Repair needed |
|---|---|---|
| Stalled Deal Reviver | 10/12 | — |
| AI Upsell Agent | 8/12 | relabel load node |
| CRM Contact Enricher | 8/12 | — |
| AI Cold Calling Agent | 7/12 | — |
| Coffee Chat Outreach Agent | 7/12 | — |
| One-Person CRM Digest | 7/12 | relabel load node |
| Pipeline Health Reporter | 7/12 | relabel load node |
| Cold Email Campaign | 6/12 | add loop |
| Lead Follow-up Agent | 6/12 | needs real trigger |
| LinkedIn Prospect Finder | 6/12 | add loop |
| Prospect Scout | 6/12 | add loop |

#### Operations (11)

| Agent | Score | Repair needed |
|---|---|---|
| Appointment Booking Agent | 10/12 | — |
| Employee Knowledge Agent | 10/12 | — |
| Overflow & Referral Finder | 10/12 | — |
| Contract Renewal Agent | 10/12 | — |
| Deadline & Statute Guardian | 10/12 | — |
| Inventory Alert Agent | 9/12 | — |
| Milestone Delivery Tracker | 9/12 | — |
| Appointment Reminder | 7/12 | — |
| Vendor Payment Reminder | 7/12 | — |
| Daily Team Digest | 6/12 | relabel load node |
| Food & Beverage Procurement Bot | 6/12 | relabel load node |

#### Real Estate (11)

| Agent | Score | Repair needed |
|---|---|---|
| Maintenance Request Router | 9/12 | — |
| Contract Deadline Tracker | 7/12 | add loop, relabel load node |
| Past Client Check-In | 7/12 | — |
| Sphere of Influence Touchpoint | 7/12 | — |
| Lease Renewal Campaign | 6/12 | add loop, relabel load node |
| Monthly Market Report | 5/12 | add loop, relabel load node |
| Rent Collection Reminder | 5/12 | relabel load node |
| Seller Activity Report | 5/12 | add loop, relabel load node |
| Buyer Pre-Qual Bot | 4/12 | add loop, needs real trigger |
| Closing Gift Coordinator | 4/12 | add loop, relabel load node |
| Expired Listing Outreach | 4/12 | add loop, relabel load node |

#### Finance (10)

| Agent | Score | Repair needed |
|---|---|---|
| Expense Receipt Categorizer | 10/12 | — |
| Financial News Monitor | 10/12 | — |
| Solo Invoice Chaser | 10/12 | — |
| Cash Runway Tracker | 9/12 | relabel load node |
| Invoice Automator | 9/12 | — |
| Invoice Collection Agent | 8/12 | relabel load node |
| Weekly Cash Flow Summary | 8/12 | — |
| Tax Deadline Alert Agent | 8/12 | — |
| Rate Increase Advisor | 7/12 | relabel load node |
| Revenue Milestone Alerts | 7/12 | needs real trigger |

#### E-Commerce (9)

| Agent | Score | Repair needed |
|---|---|---|
| Back-in-Stock Alert | 10/12 | — |
| Post-Purchase Review Request | 10/12 | — |
| Proactive Shipping Update | 10/12 | — |
| Return & Refund Handler | 10/12 | — |
| Cart Recovery Agent | 8/12 | — |
| Customer LTV Tracker | 8/12 | — |
| Post-Purchase Upsell | 8/12 | — |
| VIP Customer Identifier | 8/12 | add loop |
| Shopify Win-Back Campaign | 6/12 | add loop |

#### Trades (6)

| Agent | Score | Repair needed |
|---|---|---|
| Emergency Call Router | 10/12 | — |
| Negative Review Defender | 10/12 | — |
| Equipment Warranty Tracker | 9/12 | relabel load node |
| Invoice Payment Chaser | 8/12 | — |
| Equipment Age Alert | 7/12 | add loop, relabel load node |
| Google My Business Poster | 7/12 | — |

#### Marketing (5)

| Agent | Score | Repair needed |
|---|---|---|
| Brand Intelligence Analyst | 8/12 | — |
| Event Promotion Campaign | 8/12 | — |
| Social Media Scheduler | 8/12 | — |
| Google Review Booster | 7/12 | needs real trigger |
| Content Calendar Planner | 5/12 | needs real trigger |

#### Productivity (5)

| Agent | Score | Repair needed |
|---|---|---|
| Email Inbox Agent | 10/12 | — |
| End-of-Day Shutdown Ritual | 8/12 | — |
| Slack Channel Digest | 8/12 | — |
| Weekly Founder Reflection & Burnout Check | 8/12 | — |
| Meeting Notes Summarizer | 7/12 | — |

#### Reputation (4)

| Agent | Score | Repair needed |
|---|---|---|
| Brand Sentiment Monitor | 10/12 | — |
| Personal Brand Mention Monitor | 10/12 | — |
| Review Generation Agent | 7/12 | needs real trigger |
| Review Responder | 7/12 | needs real trigger |

#### HR (4)

| Agent | Score | Repair needed |
|---|---|---|
| Resume Screener — General & Finance Roles | 8/12 | add loop |
| Job Description Writer | 5/12 | needs real trigger |
| Offer Letter Generator | 5/12 | needs real trigger |
| Deal Experience Analyzer | 4/12 | needs real trigger |

#### Communication (3)

| Agent | Score | Repair needed |
|---|---|---|
| AI Receptionist | 10/12 | — |
| Scope Creep Detector | 10/12 | — |
| Missed Call Rescue | 8/12 | add loop |

#### Support (3)

| Agent | Score | Repair needed |
|---|---|---|
| AI Customer Support | 10/12 | — |
| SMS Support Bot | 10/12 | — |
| Client Pulse Check | 8/12 | — |

#### Content (3)

| Agent | Score | Repair needed |
|---|---|---|
| Daily News Digest | 8/12 | — |
| AI Blog Writer | 5/12 | needs real trigger |
| Content Batch Producer | 5/12 | needs real trigger |

#### CX (3)

| Agent | Score | Repair needed |
|---|---|---|
| NPS Response Automator | 7/12 | needs real trigger |
| Post-Purchase Feedback | 7/12 | needs real trigger |
| Churn Risk Detector | 6/12 | add loop, relabel load node |


## Prototype (parked)

#### Strategy (15)

| Agent | Score | Why parked |
|---|---|---|
| Weekly Data Reporter | 6/12 | mislabelled nodes |
| Weekly KPI Brief | 6/12 | mislabelled nodes |
| Customer Lifetime Value Analyzer | 6/12 | fan-out bug |
| Growth Channel Scout | 6/12 | fan-out bug |
| SWOT Analysis Generator | 6/12 | fan-out bug |
| Multi-Location Revenue Intelligence | 5/12 | fan-out bug |
| Competitor Teardown | 5/12 | no self-start trigger |
| Finance Talent Market Mapper | 5/12 | no self-start trigger |
| Quarterly Strategic Planner | 5/12 | fan-out bug |
| Strategic Decision Advisor | 5/12 | no self-start trigger |
| AI Web Researcher | 5/12 | no self-start trigger |
| Deep Research Agent | 5/12 | no self-start trigger |
| MCP Web Researcher | 5/12 | no self-start trigger |
| Market Sizing & TAM Calculator | 3/12 | fan-out bug |
| Research Team (Multi-Agent) | 3/12 | fan-out bug |

#### Trades (14)

| Agent | Score | Why parked |
|---|---|---|
| Weekly Business Report | 7/12 | mislabelled nodes |
| Dormant Customer Reactivation | 6/12 | fan-out bug |
| Fleet Service Alert | 6/12 | fan-out bug |
| Maintenance Agreement Renewal | 6/12 | fan-out bug |
| Permit & Inspection Tracker | 6/12 | fan-out bug |
| Quote Follow-up Agent | 6/12 | no self-start trigger |
| Filter Replacement Reminder | 5/12 | fan-out bug |
| HVAC Tune-Up Campaign | 5/12 | fan-out bug |
| Job Completion Workflow | 5/12 | no self-start trigger |
| Neighborhood Canvasser | 5/12 | no self-start trigger |
| Referral Harvester | 5/12 | no self-start trigger |
| Seasonal Maintenance Outreach | 5/12 | fan-out bug |
| Service Plan Upsell | 5/12 | fan-out bug |
| Crew Morning Briefing | 4/12 | fan-out bug |

#### Operations (9)

| Agent | Score | Why parked |
|---|---|---|
| Stock Level Monitor | 9/12 | below quality bar |
| Wholesale Order Processor | 6/12 | fan-out bug |
| Legal Case Intake | 6/12 | no self-start trigger |
| Solo Consultant Meeting Prep | 5/12 | fan-out bug |
| Morning Ops Brief | 5/12 | fan-out bug |
| Weekly Performance Wrap | 5/12 | fan-out bug |
| Client Intake & Conflict Screener | 5/12 | fan-out bug |
| Reservation Flow Manager | 3/12 | fan-out bug |
| Cancellation Waitlist Filler | 2/12 | fan-out bug |

#### Sales (8)

| Agent | Score | Why parked |
|---|---|---|
| Dormant Client Reactivation | 7/12 | mislabelled nodes |
| Coffee Chat Prep Brief | 5/12 | no self-start trigger |
| Contract & Proposal Sender | 5/12 | no self-start trigger |
| Lead Capture Bot | 5/12 | fan-out bug |
| Proposal Writer | 5/12 | no self-start trigger |
| Meeting Prep Intelligence | 4/12 | mislabelled nodes |
| Win-Back Campaign | 4/12 | fan-out bug |
| Referral Request Agent | 2/12 | fan-out bug |

#### Real Estate (8)

| Agent | Score | Why parked |
|---|---|---|
| Lease Renewal Engine | 6/12 | fan-out bug |
| FSBO Prospector | 4/12 | fan-out bug |
| Post-Showing Nurture | 4/12 | fan-out bug |
| Price Reduction Alert | 3/12 | fan-out bug |
| Social Listing Poster | 3/12 | fan-out bug |
| Listing Description Writer | 2/12 | fan-out bug |
| New Listing Alert | 1/12 | fan-out bug |
| Open House Promoter | 1/12 | fan-out bug |

#### Marketing (6)

| Agent | Score | Why parked |
|---|---|---|
| LinkedIn Ghostwriter | 5/12 | no self-start trigger |
| Marketing Strategy Executor | 5/12 | fan-out bug |
| Press Release Writer | 5/12 | no self-start trigger |
| SEO Content Optimizer | 5/12 | no self-start trigger |
| Testimonial Collector | 5/12 | no self-start trigger |
| Email List Segmenter | 4/12 | fan-out bug |

#### Finance (5)

| Agent | Score | Why parked |
|---|---|---|
| 60-Day Overdue Recovery | 6/12 | fan-out bug |
| Monthly Business Report | 6/12 | mislabelled nodes |
| Business Finance Coach | 4/12 | fan-out bug |
| VC Deal Scout | 3/12 | fan-out bug |
| Client Document Collector | 3/12 | fan-out bug |

#### Content (5)

| Agent | Score | Why parked |
|---|---|---|
| Content Production Team (Multi-Agent) | 5/12 | no self-start trigger |
| Content Repurposer | 5/12 | no self-start trigger |
| Podcast Show Notes Writer | 5/12 | no self-start trigger |
| YouTube Script Writer | 5/12 | no self-start trigger |
| Competitor Content Analyzer | 3/12 | fan-out bug |

#### Fitness (4)

| Agent | Score | Why parked |
|---|---|---|
| At-Risk Member Win-Back | 7/12 | fan-out bug |
| Class & Session Reminder | 5/12 | fan-out bug |
| Membership Renewal Agent | 5/12 | fan-out bug |
| New Member 30-Day Onboarding Journey | 5/12 | no self-start trigger |

#### CX (3)

| Agent | Score | Why parked |
|---|---|---|
| NPS & Satisfaction Survey | 6/12 | no self-start trigger |
| "Say No" Assistant | 5/12 | fan-out bug |
| Solo Client Onboarding Concierge | 5/12 | no self-start trigger |

#### Healthcare (3)

| Agent | Score | Why parked |
|---|---|---|
| Post-Appointment Follow-up | 7/12 | no self-start trigger |
| Patient Lifecycle Manager | 6/12 | fan-out bug |
| Patient Recall Campaign | 4/12 | fan-out bug |

#### Insurance (3)

| Agent | Score | Why parked |
|---|---|---|
| Coverage Gap & Cross-Sell Finder | 7/12 | fan-out bug |
| Policy Renewal Agent | 6/12 | fan-out bug |
| Renewal At-Risk Retention Agent | 4/12 | fan-out bug |

#### E-Commerce (2)

| Agent | Score | Why parked |
|---|---|---|
| Bundle Recommendation Engine | 5/12 | no self-start trigger |
| Product Description Writer | 5/12 | no self-start trigger |

#### HR (2)

| Agent | Score | Why parked |
|---|---|---|
| Finance Candidate Sourcer | 3/12 | fan-out bug |
| Recruiter Outreach Personalizer | 3/12 | fan-out bug |

#### Communication (1)

| Agent | Score | Why parked |
|---|---|---|
| Client Update Newsletter | 6/12 | mislabelled nodes |

#### Engineering (1)

| Agent | Score | Why parked |
|---|---|---|
| Code Review Agent | 5/12 | no self-start trigger |

#### Construction (1)

| Agent | Score | Why parked |
|---|---|---|
| Job Cost Sentinel | 5/12 | no self-start trigger |


## Cut

- Coffee Chat Follow-Up Writer (Sales, 4/12)
- Cold Outreach Writer (Sales, 4/12)
- Late Invoice Recovery (Finance, 3/12)
- Email Drip Sequence Generator (Marketing, 4/12)
- Flash Sale Launcher (E-Commerce, 4/12)
- New Product Launch Campaign (E-Commerce, 4/12)
- Post-Purchase Thank You (E-Commerce, 4/12)
- HR Onboarding Agent (HR, 4/12)
- Interview Scheduler (HR, 4/12)
- No-Show Recovery (Scheduling, 4/12)
- Meeting Action Item Tracker (Operations, 4/12)
- New Customer Onboarding Sequence (CX, 4/12)
- New Customer Welcome (CX, 4/12)
- Tax Set-Aside Calculator (Accounting, 3/12)
- Vacancy Filler Campaign (Real Estate, 4/12)
- Before & After Social Post (Trades, 4/12)
- Job Profitability Tracker (Trades, 4/12)
- Claims Follow-up Agent (Insurance, 4/12)

## Implementation order

1. Create `Backend/data/prototypeAgents.js` exporting `PROTOTYPE_AGENTS`; move the 90 parked entries.
2. Delete the 18 cut entries from `agents.js`.
3. Apply the 43 repairs to live agents.
4. Apply the six category folds.
5. Rebuild `SPARKS` to ~40; assert every `agentId` resolves.
6. Verify: 100 agents, every workflow passes the four-point bar, no dangling Spark refs.

## Risks

- **No test suite.** Verification is a written assertion script plus running the app.
- **Marketplace seed** reads `BUILTIN_AGENTS`; already-installed instances hold their own
  workflow copy, so live users are unaffected by parking a template — but any installed
  instance of a parked agent keeps running. Not addressed here.
- **The 100 is editorial.** Scoring caught the defects; whether each agent is worth selling
  is a judgment call in this document for you to redline.
