export const person = {
  name: 'Navnisha',
  intro:
    "Hi! I'm Navnisha, a Computer Science student specializing in AI and Big Data. I'm passionate about AI-driven innovation, frontend development, and UI/UX design, with a love for creating visually engaging, interactive and user-friendly digital experiences.",
  services:
    'I create websites, graphic designs, typography, and visual content, exploring UI/UX design to craft engaging digital experiences with clarity, balance, creativity, and purpose.',
  roles: ['Computer Scientist', 'UI/UX Designer', 'Graphic Designer', 'Video Editor', 'Typographer'],
  traits: ['Creativity', 'Aesthetic', 'Passion', 'Analytical', 'Interest', 'Adaptive', 'Visually pleasing', 'User focused'],
} as const;

export const contact = {
  workMail: 'navnisha2020@gmail.com',
  uniMail: 'nsk381@uowmail.edu.au',
  socials: [
    { label: 'LinkedIn', href: 'https://www.linkedin.com/in/navnisha-konath/' },
    { label: 'Instagram', href: 'https://www.instagram.com/its.not.nav_19' },
    { label: 'WhatsApp', href: 'https://wa.me/971582774616' },
  ],
} as const;

export type Project = {
  slug: string;
  title: string;
  description: string;
  /** What the website is, shown in the project panel. */
  about: string;
  link: string;
  image: string;
  alt: string;
  /** The site on a laptop and a phone, shown at the top of the project panel. */
  mockup: string;
};

export const projects: readonly Project[] = [
  {
    slug: 'estaro',
    title: 'Estaro',
    description: 'Where every space becomes home',
    about: 'A website for a real estate company that puts people before listings. It guides buyers and sellers from the first conversation to the keys in hand, with property search, agent support, mortgage help and market advice in one place.',
    link: 'https://estaro-real-estate.navnisha.tech/',
    image: '/work/estaro.webp',
    alt: 'Estaro Real Estate website with a modern residence above the clouds and the headline Where every space becomes home',
    mockup: '/mockups/estaro.webp',
  },
  {
    slug: 'studentverse',
    title: 'StudentVerse',
    description: 'Deals built for students',
    about: 'A loud, zine-style website for a student discount app covering coffee, food, gyms, attractions and rooms to rent. Visitors flip deal cards, scratch a daily luck card, plan a cheap day out with an AI buddy, spin a slot machine to pick an outing, tear off a ticket and work out how much they could save in a year.',
    link: 'https://student-verse.navnisha.tech/',
    image: '/work/studentverse.webp',
    alt: 'StudentVerse website with a takeaway coffee cup covered in discount stickers and the headline Deals built for students',
    mockup: '/mockups/studentverse.webp',
  },
  {
    slug: 'selene',
    title: 'Selene',
    description: 'Holidays on the Moon, a design concept',
    about: 'A concept website for holidays on the Moon. Visitors follow a mission log from launch to first steps, watch the 384,400 km trajectory draw itself as they scroll, test how high they could jump in lunar gravity, and pick one of three missions before putting their name on the manifest.',
    link: 'https://selene-outerspace.navnisha.tech/',
    image: '/work/selene.webp',
    alt: 'Selene website with an astronaut on the Moon watching the Earth rise and the headline Earthrise',
    mockup: '/mockups/selene.webp',
  },
  {
    slug: 'nacre-perfume',
    title: 'Nacré Perfume',
    description: 'A fragrance inspired by sea, light, and skin',
    about: 'A website for an eau de parfum, told like a walk from the sea to the skin. Visitors drift through the story underwater, then peel back seashells to uncover the top, heart and base notes of Nacré N° 01.',
    link: 'https://perfume-nacre.navnisha.tech',
    image: '/work/nacre.webp',
    alt: 'Nacré Perfume website with a perfume bottle in a seashell underwater and the headline Some things stay with you',
    mockup: '/mockups/nacre.webp',
  },
  {
    slug: 'sugar-bloom',
    title: 'Sugar & Bloom',
    description: 'A bakery with the roof lifted off',
    about: 'An interactive 3D website for a corner bakery. Visitors look down into the shop with its roof off, switch the lights, ovens and street lamps on and off, then walk through the front door, past the counter and into the dough room, and fill a box to take home.',
    link: 'https://sugar-bloom.navnisha.tech/',
    image: '/work/sugar-bloom.webp',
    alt: 'Sugar & Bloom website with a cutaway 3D model of a bakery, its ovens lit, and the headline The Bakery',
    mockup: '/mockups/sugar-bloom.webp',
  },
  {
    slug: 'record-wall',
    title: 'Record Wall',
    description: 'A record collection you can pull off the shelf',
    about: 'A personal record collection set in a quiet white room. Visitors browse album covers along the wall, pull a record from the shelf by its spine, press play, or hit shuffle and let the room choose.',
    link: 'https://record-wall.navnisha.tech/',
    image: '/work/record-wall.webp',
    alt: 'Record Wall website with album covers on the wall of a white room above a shelf of colourful record spines',
    mockup: '/mockups/record-wall.webp',
  },
  {
    slug: 'choco-monarch',
    title: 'Choco Monarch',
    description: 'A chocolate café you can stir',
    about: 'A website for a Belgian chocolate café in Dubai and Sharjah. Visitors stir the name in a pool of molten chocolate, watch a waffle being poured and topped as they scroll, snap off a day of the week to see its offers, and spin a turntable of dishes to build their own list.',
    link: 'https://chocomonarch.navnisha.tech/',
    image: '/work/choco-monarch.webp',
    alt: 'Choco Monarch website with the name in cream letters swirling in a pool of molten dark chocolate',
    mockup: '/mockups/choco-monarch.webp',
  },
  {
    slug: 'olive-lab',
    title: 'Olive Lab',
    description: 'Enterprise AI, robotics & deep-tech',
    about: 'A website for an AI and deep-tech company in Dubai. It covers their business software, robotics and computer vision work, from a humanoid robot platform to a smart pill dispenser, and shows how ideas go from prototype to production.',
    link: 'https://olive-lab.navnisha.tech/',
    image: '/work/olive-lab.webp',
    alt: 'Olive Labs website featuring two robotic arms and the headline Enterprise AI, robotics & deep-tech',
    mockup: '/mockups/olive-lab.webp',
  },
  {
    slug: 'scanvas',
    title: 'Scanvas',
    description: 'Turn your QR code into art',
    about: 'A gallery and studio for QR codes that hide a picture and still scan. Visitors spin through a spiral of illustrated codes, then make their own: drop in an image, drag and zoom it right on the code, mark the part that matters most and download it, all without leaving the browser.',
    link: 'https://scanvas.navnisha.tech/',
    image: '/work/scanvas.webp',
    alt: 'Scanvas website with a spiral of illustrated QR codes around the headline Turn your QR code into art',
    mockup: '/mockups/scanvas.webp',
  },
  {
    slug: 'slow-coffee',
    title: 'Slow Coffee',
    description: 'Selected website and identity concepts',
    about: 'A website for a coffee brand that believes in slowing down. A single roasted bean turns into a warm latte as the story unfolds, leading into three signature blends and simple brewing guides for pour-over, French press and espresso.',
    link: 'https://slow-coffee.navnisha.tech',
    image: '/work/slow-coffee.webp',
    alt: 'Slow Coffee website featuring a roasted coffee bean and the headline Wake the Beans',
    mockup: '/mockups/slow-coffee.webp',
  },
  {
    slug: 'elevanta-ai',
    title: 'Elevanta AI',
    description: 'Elevate business. Automate intelligence.',
    about: 'A website for a Dubai-based AI automation company. It lays out eight services, from WhatsApp and customer service automation to AI agents and document intelligence, and shows how each one fits into different industries.',
    link: 'https://elevanta-ai.navnisha.tech/',
    image: '/work/elevanta.webp',
    alt: 'Elevanta AI website with a city skyline and the headline Elevate business. Automate intelligence.',
    mockup: '/mockups/elevanta.webp',
  },
  {
    slug: 'decode-game',
    title: 'Decode Game',
    description: 'An interactive digital mystery',
    about: 'A puzzle game set inside a secret digital archive. Players intercept a signal, crack three layers of encryption and uncover a hidden message. It takes about five minutes, and every reset brings a fresh set of puzzles.',
    link: 'https://decode-mystery.navnisha.tech',
    image: '/work/decode.webp',
    alt: 'Decode Game digital archive website with a glowing blue signal and the headline The truth is in the code',
    mockup: '/mockups/decode.webp',
  },
];

export const skills: readonly { title: string; items: readonly string[] }[] = [
  { title: 'Design', items: ['Figma', 'Photoshop', 'Affinity', 'Canva'] },
  { title: 'Video', items: ['CapCut'] },
  { title: 'Languages', items: ['Python', 'JavaScript', 'TypeScript', 'SQL', 'HTML', 'CSS', 'GLSL'] },
  { title: 'Frontend', items: ['React', 'Next.js', 'Tailwind CSS', 'CSS Modules', 'shadcn/ui', 'Base UI'] },
  { title: 'Animation', items: ['GSAP', 'Framer Motion', 'Lenis', 'Matter.js'] },
  { title: '3D', items: ['Three.js', 'WebGL', 'OGL', 'HTML Canvas'] },
  { title: 'Databases', items: ['MySQL', 'PostgreSQL', 'MongoDB'] },
  { title: 'Gen AI', items: ['Prompt engineering', 'AI-assisted development', 'Claude Code'] },
  { title: 'Tools', items: ['Git', 'npm', 'ESLint'] },
];

const designTitles: Record<number, string> = {
  12: 'Focus', 13: 'Mind', 14: 'Dua', 15: 'Bloom', 16: 'Become who you decide to be', 17: 'Chill',
  18: 'Chase your purpose', 19: 'The Weeknd', 20: 'Kanye West', 21: 'The NBHD', 22: 'Billie Eilish',
  23: 'Halftone portrait', 24: 'Dream big, aim high', 25: 'Never give up', 26: 'Corvette', 27: 'McLaren',
  28: 'Ariana Grande', 29: 'A sense of life', 30: 'They can’t stop the vision', 31: '1967', 32: 'Chroma',
  33: 'Unmatched clarity', 34: 'Let it happen', 35: 'Two cars, after dark', 36: 'Porsche at sunset',
  37: 'Neon alley', 38: 'Driven by dreams', 39: 'Duality', 40: 'Erling Haaland', 41: 'Since when?',
  42: 'Stylish', 43: 'Make your move', 44: 'Love what you do', 45: 'Vibe', 46: 'Tokyo', 47: 'Signal is weak',
  48: 'Hyderabad', 49: 'Chaos in cute form', 50: 'Wreck', 51: 'I’mma do my own thing', 52: 'Kendrick Lamar',
  53: 'Smart', 54: 'The more you look', 55: 'The view from halfway down', 56: 'Diet Coke',
};

// Ordered by colour: pink, purple, blue, green, yellow, orange, red, white, black.
const designOrder = [
  49, 50, 54, 28, 56, 23, 38, 30, 32, 12, 18, 42, 47, 44, 45, 17, 19, 24, 26, 29, 39, 21, 37, 22, 52, 34, 41, 15, 48,
  33, 25, 16, 36, 14, 40, 46, 51, 55, 27, 43, 31, 20, 13, 35, 53,
];

export type Design = { id: number; title: string; full: string; thumb: string };

export const designs: readonly Design[] = designOrder.map((id) => ({
  id,
  title: designTitles[id],
  full: `/designs/full/${id}.webp`,
  thumb: `/designs/thumb/${id}.webp`,
}));

export const chapters = [
  { id: 'top', label: 'Home' },
  { id: 'about', label: 'About' },
  { id: 'make', label: 'What I do' },
  { id: 'skills', label: 'Skills' },
  { id: 'designs', label: 'Designs' },
  { id: 'work', label: 'Work' },
  { id: 'contact', label: 'Contact' },
] as const;
