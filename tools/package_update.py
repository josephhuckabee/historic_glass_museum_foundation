"""Build the specific privacy rollout, never a copy of the working directory."""
import hashlib
from pathlib import Path
import xml.etree.ElementTree as ET
from zipfile import ZipFile, ZIP_DEFLATED

ROOT = Path(__file__).resolve().parents[1]
DOMAIN = 'https://historicalglassmuseum.com/'
GOOGLE = 'google8c3d6cbed89d18b9.html'
BING = 'BingSiteAuth.xml'
VERIFICATION = {
    GOOGLE: 'aea16f86d969fbb21717b62dd6631509352115d404743e3aaffce31e5f2c720c',
    BING: '36b471bb42fe2a5a2d4ffda098687312862c8af7305531c52256979f58647adb'
}
PAGES = ('404.html', 'about-us.html', 'accessibility.html', 'contact-us.html',
         'donations.html', 'gallery.html', 'gift-shop.html', 'index.html',
         'membership-application.html', 'newsletter.html', 'privacy.html',
         'resources.html', 'support-us.html', 'unsubscribe.html')


def release_files():
    for name, digest in VERIFICATION.items():
        file = ROOT / name
        if not file.is_file() or hashlib.sha256(file.read_bytes()).hexdigest() != digest:
            raise ValueError('Restore the exact original ownership file: ' + name)
    if 'Sitemap: ' + DOMAIN + 'sitemap.xml' not in (ROOT / 'robots.txt').read_text().splitlines():
        raise ValueError('Review robots.txt')
    expected = {DOMAIN + ('' if name == 'index.html' else name)
                for name in PAGES if name not in ('404.html', 'unsubscribe.html')}
    urls = [e.text for e in ET.parse(ROOT / 'sitemap.xml').iterfind(
        './/{http://www.sitemaps.org/schemas/sitemap/0.9}loc')]
    if set(urls) != expected or len(urls) != len(expected):
        raise ValueError('Review sitemap domains, duplicates and public page list.')
    for page in PAGES:
        html = (ROOT / page).read_text()
        if any(html.count(name) != 1 for name in ('privacy-controls.js', 'design-refinement.css')):
            raise ValueError('Check privacy controls on ' + page)
    files = ['design-refinement.css', 'privacy-controls.js', *VERIFICATION, 'sitemap.xml', *PAGES]
    if any((ROOT / name).is_symlink() for name in files):
        raise ValueError('Only regular website files are allowed.')
    return files


if __name__ == '__main__':
    names = release_files()
    output = ROOT / 'museum-privacy-update.zip'
    with ZipFile(output, 'w', ZIP_DEFLATED) as archive:
        for name in names:
            archive.write(ROOT / name, name)
    with ZipFile(output) as archive:
        if archive.namelist() != names or any(archive.read(n) != (ROOT / n).read_bytes() for n in names):
            raise ValueError('ZIP verification failed.')
    print(output.name, len(names), 'files checked')
