#!/usr/bin/env python3
"""
Glowlist — convert the team's research workbook into the app's dataset.

Input : Glowlist_Data_Collection_Team5.xlsx (sheets "Products" and "Reviews",
        filled manually by the team on the retailers' websites)
Output: scraper-service/data/glowlist-dataset.json  (read by the scraper service)
        db/init.sql products block (between the GLOWLIST-PRODUCTS markers)

Usage : python3 tools/build_dataset.py path/to/workbook.xlsx

Reviews:
- If the team filled real reviews in the "Reviews" sheet for a product/retailer,
  they are used as they are (author shown as "Verified buyer" / "Customer").
- Otherwise 10 SIMULATED reviews are generated for every retailer that sells the
  product. Their star ratings are calibrated so that their average is close to
  the REAL rating the team recorded on that retailer's page; their text is mild
  and generic (texture, finish, scent, packaging) and the author is always
  "Simulated reviewer", so they can never be mistaken for real opinions.

Rules applied (and reported):
- rows with product_id "EX" (examples) and empty rows are ignored;
- a review needs product_id, retailer and an integer rating 1..5, otherwise it is
  skipped and listed in the report;
- reviewer names are never stored (the workbook has no name column on purpose).
"""
import json
import math
import random
import re
import sys
from datetime import date, datetime, timedelta
from pathlib import Path

import openpyxl

ROOT = Path(__file__).resolve().parent.parent
SOURCES = {  # workbook label -> (id, display name, review_id prefix)
    'Olive Young Global': ('oliveyoung', 'Olive Young Global', 'OYG'),
    'YesStyle': ('yesstyle', 'YesStyle', 'YS'),
    'Amazon': ('amazon', 'Amazon', 'AMZ'),
}
CATEGORIES = ['Skincare', 'Sun Care', 'Lip & Makeup', 'Hair & Body']


def text(v):
    if v is None:
        return ''
    if isinstance(v, float) and v.is_integer():
        v = int(v)
    return str(v).strip()


def num(v):
    try:
        return float(str(v).replace(',', '').strip())
    except (TypeError, ValueError):
        return None


def as_date(v):
    if isinstance(v, (datetime, date)):
        return v.strftime('%Y-%m-%d')
    s = text(v)
    for fmt in ('%Y-%m-%d', '%d/%m/%Y', '%m/%d/%Y', '%Y/%m/%d', '%d-%m-%Y'):
        try:
            return datetime.strptime(s, fmt).strftime('%Y-%m-%d')
        except ValueError:
            pass
    return None


def yes(v):
    return text(v).upper() in ('Y', 'YES', 'TRUE', '1')


def clean_url(u):
    """Shorter, stable links: Amazon -> /dp/ASIN, Olive Young -> no tracking parameter."""
    u = text(u)
    if not u:
        return None
    m = re.search(r'amazon\.com/(?:.*?/)?(?:dp|gp/aw/d|gp/product)/([A-Z0-9]{10})', u)
    if m:
        return f'https://www.amazon.com/dp/{m.group(1)}'
    if 'oliveyoung.com' in u:
        m = re.search(r'prdtNo=([A-Za-z0-9]+)', u)
        if m:
            return f'https://global.oliveyoung.com/product/detail?prdtNo={m.group(1)}'
    return u


def clean_image(u):
    """Amazon CDN links sometimes contain a measurement segment (/W/.../) that is not needed."""
    u = text(u)
    return re.sub(r'(m\.media-amazon\.com/images)/W/[^/]+/images', r'\1', u) if u else u


def clean_description(d, limit=260):
    lines = [l.strip(' .') for l in text(d).splitlines() if l.strip()]
    out = '. '.join(lines)
    if out and not out.endswith('.'):
        out += '.'
    if len(out) > limit:
        out = out[:limit].rsplit(' ', 1)[0] + '…'
    return out


def rows_as_dicts(ws):
    rows = list(ws.iter_rows(values_only=True))
    head = [text(h) for h in rows[0]]
    return [dict(zip(head, r)) for r in rows[1:]]


def sql(s):
    return "'" + str(s).replace("\\", "\\\\").replace("'", "''") + "'"


# ---------------------------------------------------------------------------
# Simulated reviews (used only where the team did not enter real reviews)
# ---------------------------------------------------------------------------
SIM_PER_RETAILER = 10
SIM_TEXT = {
    'Skincare': {
        'pros': ['deeply hydrating', 'absorbs quickly', 'gentle on my skin', 'no sticky finish', 'calms redness',
                 'skin feels plump', 'lightweight texture', 'layers well under sunscreen'],
        'cons': ['slightly sticky feel', 'noticeable scent', 'slow visible results', 'not rich enough for dry skin',
                 'basic packaging', 'high price'],
    },
    'Sun Care': {
        'pros': ['no white cast', 'lightweight texture', 'no eye sting', 'makeup-friendly finish', 'dewy finish',
                 'absorbs quickly'],
        'cons': ['shiny finish', 'moisturiser pilling', 'small tube', 'slight greasy feel'],
    },
    'Lip & Makeup': {
        'pros': ['long-lasting colour', 'glossy finish', 'not sticky', 'pretty shade', 'keeps lips soft',
                 'pleasant scent'],
        'cons': ['colour fades quickly', 'slightly sticky feel', 'shade differs from photo', 'drying effect'],
    },
    # product-type override (see simulate_reviews): a lip MASK is care, not colour
    'Lip Mask': {
        'pros': ['soft lips overnight', 'pleasant berry scent', 'rich balmy texture', 'visibly smoother lips'],
        'cons': ['slightly sticky feel', 'small jar', 'messy without spatula'],
    },
    'Hair & Body': {
        'pros': ['soft and smooth result', 'pleasant scent', 'absorbs quickly', 'not greasy'],
        'cons': ['scent fades quickly', 'heavy texture', 'small bottle'],
    },
}


def rating_distribution(target):
    """Probabilities for 1..5 stars whose expected value equals `target`
    (a bell shape around a centre found by binary search)."""
    target = min(max(target, 1.2), 4.95)
    def probs(mu):
        w = [math.exp(-((k - mu) ** 2) / (2 * 0.9 ** 2)) for k in range(1, 6)]
        t = sum(w)
        return [x / t for x in w]
    lo, hi = -3.0, 9.0
    for _ in range(60):
        mid = (lo + hi) / 2
        if sum(k * p for k, p in zip(range(1, 6), probs(mid))) < target:
            lo = mid
        else:
            hi = mid
    return probs((lo + hi) / 2)


def simulate_reviews(product, source_id, source_name, prefix, site_rating, checked):
    """10 deterministic simulated reviews whose mean is close to the real site rating."""
    rng = random.Random(f"glowlist-{product['id']}-{source_id}")
    target = site_rating if site_rating else 4.3
    dist = rating_distribution(target)
    # best of 200 draws: the sample mean of 10 reviews stays close to the real rating
    best = None
    for _ in range(200):
        draw = rng.choices(range(1, 6), weights=dist, k=SIM_PER_RETAILER)
        gap = abs(sum(draw) / len(draw) - target)
        if best is None or gap < best[0]:
            best = (gap, draw)
    ratings = best[1]
    pool = SIM_TEXT['Lip Mask'] if re.search(r'lip.*mask', product['name'], re.I) else SIM_TEXT.get(product['category'], SIM_TEXT['Skincare'])
    end = datetime.strptime(checked or '2026-11-29', '%Y-%m-%d')
    kind = product['name'].split()[-1].lower() if product['name'] else 'product'
    out = []
    for n, stars in enumerate(ratings, start=1):
        pro, pro2 = rng.sample(pool['pros'], 2)
        con = rng.choice(pool['cons'])
        if stars == 5:
            title = rng.choice(['Holy grail', 'Love it', 'Will repurchase', f'Best {kind}'])
            body = f'{pro.capitalize()} and {pro2}. ' + rng.choice(['Will repurchase.', 'Highly recommend.', 'Part of my routine now.'])
        elif stars == 4:
            title = rng.choice(['Very good', 'Really nice', 'Happy with it', 'Solid choice'])
            body = f'{pro.capitalize()} and {pro2}. Only small issue: {con}.'
        elif stars == 3:
            title = rng.choice(['It is okay', 'Mixed feelings', 'Average for me'])
            body = f'Pros: {pro}. Cons: {con}. ' + rng.choice(['Not sure I will repurchase.', 'Not bad, not great.'])
        else:
            title = rng.choice(['Not for me', 'Did not work for me', 'Disappointed'])
            body = f'{con.capitalize()}. ' + rng.choice(['It did not suit me.', 'Expected more from the reviews.', 'Not for me.'])
        created = end - timedelta(days=rng.randint(1, 120), hours=rng.randint(0, 23))
        out.append({
            'product_id': product['id'],
            'review_id': f"{prefix}_P{product['id']:02d}_{n:03d}",
            'source': source_name,
            'author': 'Simulated reviewer',
            'rating': stars,
            'title': title,
            'body': body,
            'created_at': created.strftime('%Y-%m-%dT%H:00:00Z'),
            'verified_purchase': False,  # never claim a verification that did not happen
            'simulated': True,
            'translated': False,
            'review_url': None,
        })
    return out


def main(path):
    wb = openpyxl.load_workbook(path, data_only=True)
    report = []

    # -------------------------------------------------------------- products
    products = []
    for r in rows_as_dicts(wb['Products']):
        pid = text(r.get('product_id'))
        if not pid.isdigit() or not text(r.get('product_name')):
            continue
        listings = {}
        for label, (sid, name, _) in SOURCES.items():
            listings[sid] = {
                'source': name,
                'url': clean_url(r.get(f'{sid}_url')),
                'site_rating': num(r.get(f'{sid}_rating')),
                'site_review_count': int(num(r.get(f'{sid}_review_count')) or 0) or None,
                'available': yes(r.get(f'{sid}_available')) if text(r.get(f'{sid}_available')) else bool(text(r.get(f'{sid}_url'))),
            }
        category = text(r.get('category'))
        if category not in CATEGORIES:
            report.append(f'product {pid}: unknown category "{category}" -> Skincare')
            category = 'Skincare'
        image = clean_image(r.get('image_url'))
        if image and not re.match(r'^https?://', image):
            report.append(f'product {pid}: image_url is not a link, ignored')
            image = ''
        products.append({
            'id': int(pid),
            'brand': text(r.get('brand')),
            'name': text(r.get('product_name')),
            'category': category,
            'size': text(r.get('size')),
            'price_usd': num(r.get('price_usd')),
            'description': clean_description(r.get('short_description_en')),
            'image_url': image or None,
            'checked_date': as_date(r.get('checked_date')),
            'listings': listings,
        })
    products.sort(key=lambda p: p['id'])
    known = {p['id'] for p in products}

    # -------------------------------------------------------------- reviews
    reviews = []
    counters = {}
    for i, r in enumerate(rows_as_dicts(wb['Reviews']), start=2):
        pid = text(r.get('product_id'))
        if not pid.isdigit():
            continue
        rating = num(r.get('rating'))
        body = text(r.get('review_text_en'))
        if rating is None and not body:
            continue  # empty row
        label = text(r.get('retailer'))
        if label not in SOURCES:
            report.append(f'Reviews row {i}: unknown retailer "{label}", skipped')
            continue
        if int(pid) not in known:
            report.append(f'Reviews row {i}: product {pid} not in Products, skipped')
            continue
        if rating is None or not float(rating).is_integer() or not 1 <= rating <= 5:
            report.append(f'Reviews row {i}: rating "{r.get("rating")}" not 1-5, skipped')
            continue
        if not body:
            report.append(f'Reviews row {i}: empty review text, skipped')
            continue
        sid, name, prefix = SOURCES[label]
        key = (int(pid), sid)
        counters[key] = counters.get(key, 0) + 1
        d = as_date(r.get('review_date'))
        if not d:
            report.append(f'Reviews row {i}: date "{r.get("review_date")}" unreadable -> checked date used')
        verified = yes(r.get('verified_purchase'))
        reviews.append({
            'product_id': int(pid),
            'review_id': f'{prefix}_P{int(pid):02d}_{counters[key]:03d}',
            'source': name,
            'author': 'Verified buyer' if verified else 'Customer',
            'rating': int(rating),
            'title': text(r.get('title')) or None,
            'body': body,
            'created_at': f'{d or "2026-11-29"}T12:00:00Z',
            'verified_purchase': verified,
            'translated': yes(r.get('translated')),
            'review_url': text(r.get('review_url')) or None,
        })

    # Simulated reviews for every product/retailer without real reviews
    simulated = 0
    for p in products:
        for label, (sid, name, prefix) in SOURCES.items():
            listing = p['listings'][sid]
            if not listing['available'] or counters.get((p['id'], sid)):
                continue
            generated = simulate_reviews(p, sid, name, prefix, listing['site_rating'], p['checked_date'])
            reviews.extend(generated)
            counters[(p['id'], sid)] = len(generated)
            simulated += len(generated)

    collected = max([p['checked_date'] for p in products if p['checked_date']] or ['2026-11-29'])
    dataset = {
        'name': 'Glowlist research dataset — Team 5',
        'collected_on': collected,
        'method': ('Products, prices, images, links and retailer ratings collected manually by the team on the '
                   'retailers\' websites. Reviews entered by the team are real (names removed); all other reviews '
                   'are SIMULATED (author "Simulated reviewer"), calibrated on the real retailer rating.'),
        'simulated_reviews': simulated,
        'sources': [{'id': sid, 'name': name} for sid, name, _ in SOURCES.values()],
        'products': products,
        'reviews': reviews,
    }
    out = ROOT / 'scraper-service' / 'data' / 'glowlist-dataset.json'
    out.write_text(json.dumps(dataset, ensure_ascii=False, indent=2))

    # -------------------------------------------------------------- init.sql seed
    init = ROOT / 'db' / 'init.sql'
    s = init.read_text()
    start, end = '-- GLOWLIST-PRODUCTS:BEGIN', '-- GLOWLIST-PRODUCTS:END'
    lines = ["INSERT INTO categories (name) VALUES " + ', '.join(f'({sql(c)})' for c in CATEGORIES) + ';',
             'INSERT INTO products (id, name, description, price, image_url, category_id) VALUES']
    vals = []
    for p in products:
        name = f"{p['brand']} {p['name']}".strip()
        desc = ' · '.join(x for x in [p['description'], p['size']] if x)
        img = sql(p['image_url']) if p['image_url'] else 'NULL'
        vals.append(f"({p['id']}, {sql(name)}, {sql(desc)}, {p['price_usd'] or 0:.2f}, {img}, {CATEGORIES.index(p['category']) + 1})")
    block = '\n'.join(lines) + '\n' + ',\n'.join(vals) + ';'
    if start in s:
        a = s.index(start) + len(start)
        b = s.index(end)
        s = s[:a] + '\n' + block + '\n' + s[b:]
        init.write_text(s)
    else:
        report.append('db/init.sql markers not found: products not written')

    # -------------------------------------------------------------- report
    print(f'products: {len(products)}   reviews: {len(reviews)} ({simulated} simulated)   collected_on: {collected}')
    for p in products:
        per = {SOURCES[l][1]: counters.get((p["id"], SOURCES[l][0]), 0) for l in SOURCES}
        print(f"  #{p['id']:>2} {p['brand']} {p['name'][:40]:<40} " + '  '.join(f'{k}: {v}' for k, v in per.items())
              + ('' if p['image_url'] else '  [no image]'))
    if report:
        print('\nWarnings:')
        for line in report:
            print('  - ' + line)


if __name__ == '__main__':
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    main(sys.argv[1])
