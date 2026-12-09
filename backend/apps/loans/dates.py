"""Due dates and pickup deadlines. A date that falls on a weekend moves to Monday
(holidays come later, with the libraries' opening hours)."""

from datetime import date, timedelta


def next_weekday(day: date) -> date:
    while day.weekday() >= 5:  # Saturday (5) or Sunday (6)
        day += timedelta(days=1)
    return day


def add_days(start: date, days: int) -> date:
    return next_weekday(start + timedelta(days=days))
