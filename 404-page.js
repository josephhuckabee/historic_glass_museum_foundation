(() => {
        const legacyPages = new Set(["about-us", "support-us", "donations", "newsletter", "gift-shop", "gallery", "resources", "contact-us"]);
        const match = window.location.pathname.match(/\/([^/]+)\/?$/);

        if (match && legacyPages.has(match[1])) {
          const target = window.location.pathname.replace(/\/[^/]+\/?$/, `/${match[1]}.html`);
          window.location.replace(`${target}${window.location.search}${window.location.hash}`);
        }
      })();
