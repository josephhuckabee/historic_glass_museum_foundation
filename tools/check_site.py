"""Read-only smoke checks. No analytics JavaScript or credentials. Exit 1 on failure."""
import argparse
from urllib.request import Request, urlopen
from urllib.error import URLError
from package_update import DOMAIN, VERIFICATION, ROOT

checks = {
    '': b'Historical Glass Museum',
    'contact-us.html': b'Contact the Museum',
    'membership-application.html': b'print-membership',
    'privacy.html': b'privacy-choices',
    'privacy-controls.js?v=3': b'const clarityId = "zzjum40ywa"',
    'design-refinement.css?v=20261227-2': b'.privacy-box',
    'robots.txt': ('Sitemap: ' + DOMAIN + 'sitemap.xml').encode(),
    'sitemap.xml': ('<loc>' + DOMAIN + '</loc>').encode(),
    **{name: (ROOT / name).read_bytes() for name in VERIFICATION}
}


def check(base):
    failed = False
    for resource, marker in checks.items():
        url = base + resource
        try:
            req = Request(url, headers={'User-Agent': 'HistoricalGlassMuseum-SiteCheck/1.0'})
            with urlopen(req, timeout=12) as response:
                body = response.read(1024 * 1024)
                exact = resource in VERIFICATION
                valid = (body == marker) if exact else (marker in body)
                if response.status != 200 or response.url != url or not valid:
                    raise ValueError('unexpected status, redirect or content')
                print('OK', url)
        except (OSError, URLError, ValueError) as exc:
            print('FAILED', url, exc)
            failed = True
    return int(failed)


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--production', action='store_true', help='Check live site after manual deployment')
    args = parser.parse_args()
    raise SystemExit(check(DOMAIN if args.production else 'http://127.0.0.1:8091/'))
