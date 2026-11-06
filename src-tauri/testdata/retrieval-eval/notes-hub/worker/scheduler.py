"""Long-running job runner: nightly database backups and weekly digest mails."""

import subprocess
import time
from datetime import datetime, timedelta

BACKUP_HOUR = 3  # local time


class Job:
    def __init__(self, name, run, every):
        self.name = name
        self.run = run
        self.every = every
        self.next_run = datetime.now()

    def due(self, now):
        return now >= self.next_run


def backup_database():
    stamp = datetime.now().strftime("%Y%m%d")
    subprocess.run(["pg_dump", "--format=custom", f"--file=/backups/notes-{stamp}.dump"], check=True)


def next_backup_time(now):
    candidate = now.replace(hour=BACKUP_HOUR, minute=0, second=0, microsecond=0)
    return candidate if candidate > now else candidate + timedelta(days=1)


def run_forever(jobs):
    while True:
        now = datetime.now()
        for job in jobs:
            if job.due(now):
                job.run()
                job.next_run = now + job.every
        time.sleep(30)


if __name__ == "__main__":
    nightly = Job("nightly-backup", backup_database, timedelta(days=1))
    nightly.next_run = next_backup_time(datetime.now())
    run_forever([nightly])
