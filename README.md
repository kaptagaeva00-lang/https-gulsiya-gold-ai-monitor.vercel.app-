# GULSIYA EXNESS MT5 Professional Multi-Timeframe Market Monitor

Clean Exness implementation based on the fixed Biquote monitor reference. Quotes/candles are supplied only by Exness MT5; analysis, fixed levels, news and fundamental calendar retain the Biquote implementation. Read-only: no order placement.

Set `MT5_INGEST_SECRET` in Vercel and send the same key in the `x-monitor-key` header to `/api/mt5-feed`.
