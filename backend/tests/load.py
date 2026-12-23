"""Speed check:  python tests/load.py URL USERS SECONDS   (needs DEMO_PASSWORD)

Each user opens a random page every second or so. Prints how long the server took to answer.
"""

import asyncio
import os
import random
import sys
import time

import httpx

PAGES = {
    "officer": ["/requests?page={p}", "/requests?q=drain&sort=cost&page={p}", "/requests?status=submitted", "/priorities",
                "/dashboard", "/dashboard?category_id=2", "/scenarios", "/reports/allocations", "/requests/{id}"],
    "representative": ["/requests", "/requests?q=repair", "/reference-data"],
}


async def main(base: str, users: int, seconds: float) -> None:
    times: dict[str, list[float]] = {}
    errors = 0
    limits = httpx.Limits(max_connections=users + 10, max_keepalive_connections=users + 10)
    async with httpx.AsyncClient(base_url=f"{base}/api", timeout=30, limits=limits) as http:
        cookies = {}
        for who in PAGES:
            r = await http.post("/auth/login", headers={"X-Requested-With": "adillocate"}, json={
                "email": f"{who}@demo.adillocate.example", "password": os.environ["DEMO_PASSWORD"]})
            r.raise_for_status()
            cookies[who] = f"adillocate_session={r.cookies['adillocate_session']}"
        http.cookies.clear()
        stop = time.monotonic() + seconds

        async def person(n: int) -> None:
            nonlocal errors
            rng, who = random.Random(n), "officer" if n % 2 else "representative"
            await asyncio.sleep(rng.random())
            while time.monotonic() < stop:
                page = rng.choice(PAGES[who])
                start = time.perf_counter()
                r = await http.get(page.format(p=rng.randint(1, 20), id=rng.randint(8, 100)), headers={"Cookie": cookies[who]})
                times.setdefault(page, []).append(time.perf_counter() - start)
                errors += r.status_code >= 500
                await asyncio.sleep(rng.uniform(0.5, 1.5))

        await asyncio.gather(*(person(n) for n in range(users)))
    every = sorted(t for v in times.values() for t in v)
    at = lambda v, q: sorted(v)[min(len(v) - 1, int(len(v) * q))] * 1000  # noqa: E731
    print(f"{users} users, {len(every)} answers in {seconds:.0f} s, {errors} server errors")
    print(f"half within {at(every, 0.5):.0f} ms, 95% within {at(every, 0.95):.0f} ms, slowest {every[-1] * 1000:.0f} ms")
    for page, v in sorted(times.items(), key=lambda i: -at(i[1], 0.95)):
        print(f"  95% within {at(v, 0.95):5.0f} ms  {page}")


asyncio.run(main(sys.argv[1], int(sys.argv[2]), float(sys.argv[3])))
