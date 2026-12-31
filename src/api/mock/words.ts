// Made-up people and posts for the sample data. Every email uses example.com.

export const first = ['Maya', 'Aung', 'Ploy', 'Thiri', 'Kyaw', 'Nilar', 'Somchai', 'Anong', 'Zaw', 'Hnin', 'Krit', 'Mali', 'Win', 'Suda', 'Arun', 'Chai', 'Daniel', 'Priya', 'Wei', 'Lina', 'Omar', 'Sofia', 'Jun', 'Farah', 'Minh', 'Lan', 'Rizal', 'Dewi', 'Noah', 'Amara', 'Kenji', 'Yuna', 'Ravi', 'Tara', 'Leo', 'Ines', 'Htet', 'May', 'Pim', 'Nattapong'];
export const last = ['Chen', 'Min', 'Srisuk', 'Win', 'Htun', 'Oo', 'Saetang', 'Lwin', 'Naing', 'Aye', 'Wongsa', 'Thongchai', 'Tun', 'Khin', 'Patel', 'Santos', 'Reyes', 'Nguyen', 'Tran', 'Rahman', 'Lim', 'Tan', 'Wijaya', 'Park', 'Sato', 'Okafor', 'Silva', 'Haddad', 'Myint', 'Phyo'];

export const bios = ['Late-night synths and city lights.', 'Photos from the road.', 'Street food, one stall at a time.', 'Small studio, big speakers.', 'Teaching guitar since 2019.', 'Cats, coffee, code.', 'Weekend hiker.', 'I make short films.', '', '', ''];

export const captions = [
  'Golden hour, no filter.',
  'What track has been on repeat for you this week?',
  'Made this for the ride home with the city still awake.',
  'Three ingredients, ten minutes. Recipe in the comments.',
  'First market of the year. So many colours.',
  'Behind the scenes from yesterday’s shoot.',
  'Learning this riff took me two weeks. Worth it.',
  'Rainy Sunday playlist, ready when you are.',
  'My desk setup after five years of changes.',
  'We painted the whole wall in one afternoon.',
  'A quiet morning at the lake before everyone woke up.',
  'Trying the spicy noodle challenge so you don’t have to.',
  'New haircut, same me.',
  'Practice every day, even for ten minutes.',
  'Our little shop turned one today. Thank you!',
  'How I edit a video on my phone, start to finish.',
];
export const songs = ['City Still Awake', 'Paper Boats', 'Neon River', 'Slow Train North', 'Monsoon Letters', 'Half Past Blue', 'Lanterns', 'Every Other Summer', 'Static Hearts', 'Long Way Down', 'Yangon Nights', 'Glass Garden'];
export const videos = ['One pan dinner in 10 minutes', 'Beginner guitar: your first song', 'A day at the floating market', 'Fixing a bike with no tools', 'How to film in low light', 'Night walk through the old town', 'Five stretches before work', 'Drone tour of the coast', 'Restoring a 1980s radio', 'Street portraits, part 2'];

export const reported: { caption: string; format: 'post' | 'video' | 'song_mtv'; title: string; reports: ['spam' | 'scam' | 'copyright' | 'harassment' | 'adult' | 'violence' | 'other', string][] }[] = [
  { format: 'post', title: '', caption: 'Send 50 NxD and get 500 back in one hour. Message me now, only 10 places left!!!', reports: [['scam', 'They asked me to send money first and then blocked me.'], ['scam', 'Fake promise, not part of the app.'], ['spam', 'Same post in every comment section.'], ['scam', '']] },
  { format: 'song_mtv', title: 'Summer Hit (Official Video)', caption: 'Full video, best quality', reports: [['copyright', 'This is my song. I released it in March and did not give permission.'], ['copyright', 'Re-upload of an official music video.']] },
  { format: 'post', title: '', caption: 'Everyone go tell this person what you think of them', reports: [['harassment', 'They posted a screenshot of my profile and told people to message me.']] },
  { format: 'video', title: 'Watch until the end', caption: 'You will not believe it', reports: [['violence', 'Shows a real fight without a warning.'], ['violence', '']] },
  { format: 'post', title: '', caption: 'Join with my code and I pay you 1 NxD each. Make many accounts!', reports: [['spam', 'Asking people to make fake accounts for referrals.'], ['scam', '']] },
  { format: 'video', title: 'Movie night: full film', caption: 'Parts 1 to 30', reports: [['copyright', 'This is a film still in cinemas.']] },
];

export const advertisers = [
  { advertiser: 'Lumen Coffee', title: 'Your next cup is on the way', seconds: 8, revenue: 2000 },
  { advertiser: 'Siam Travel Co', title: 'Weekend trips from anywhere', seconds: 10, revenue: 4000 },
  { advertiser: 'Pocket Books', title: 'Read more, carry less', seconds: 8, revenue: 3000 },
  { advertiser: 'Kite Mobile', title: 'Data that lasts all month', seconds: 15, revenue: 6000 },
  { advertiser: 'Northwind Air', title: 'Launch week fares', seconds: 15, revenue: 120000 },
];

export const deals = [
  { advertiser: 'Baan Noodle House', title: 'Free topping this weekend', description: 'Two branches, dine-in only. The creator visits and shows the menu.', audience: 'People in Bangkok, 18 to 35', format: 'image', value: 120 },
  { advertiser: 'Tempo Music School', title: 'First lesson free', description: 'Guitar and drums for beginners.', audience: 'Music fans, 16 to 30', format: 'video', value: 260 },
  { advertiser: 'Greenleaf Tea', title: 'New jasmine blend', description: 'Product shown in a morning routine video.', audience: 'Tea and coffee drinkers', format: 'image', value: 90 },
  { advertiser: 'Orbit Headphones', title: 'Hear every layer', description: 'Unboxing and a one-week review.', audience: 'Music and tech fans', format: 'video', value: 480 },
  { advertiser: 'Mekong Bikes', title: 'Rent for a day', description: 'Riverside route with a discount code.', audience: 'Travellers in Thailand and Laos', format: 'video', value: 150 },
  { advertiser: 'Quick Gold Returns', title: 'Double your savings in 7 days', description: 'Guaranteed profit. Sign up with the link.', audience: 'Everyone', format: 'image', value: 900 },
  { advertiser: 'Nila Skincare', title: 'Three steps, no fuss', description: 'Short routine with the starter kit.', audience: 'Women, 20 to 40', format: 'image', value: 200 },
  { advertiser: 'Pixel Print Shop', title: 'Photos on canvas', description: 'Creator prints one of their own photos.', audience: 'Photography fans', format: 'image', value: 75 },
  { advertiser: 'Harbour Hostel', title: 'Stay two nights, pay one', description: 'Tour of the rooms and roof.', audience: 'Backpackers', format: 'video', value: 180 },
] as const;

export const channelIdeas = [
  { name: 'Synth Room', description: 'Unreleased tracks, project files and a monthly live session.', price: 4 },
  { name: 'Lens & Light', description: 'Photo breakdowns with settings and raw files.', price: 3 },
  { name: 'Kitchen Table', description: 'Weekly recipes that never make it to the main feed.', price: 2.5 },
  { name: 'Studio North Sessions', description: 'Full live recordings, two a month.', price: 6 },
  { name: 'Bike Clinic', description: 'Ask anything about repairs. Answers every Friday.', price: 1.5 },
];
