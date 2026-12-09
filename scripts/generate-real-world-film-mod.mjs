import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';

const modId = 'real-world-film-industry';
const databaseYear = 2024;

const slug = (value) =>
  value
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

const wikipediaTitleOverrides = new Map([
  ['Penelope Cruz', 'Penélope Cruz'],
  ['Sandra Huller', 'Sandra Hüller'],
  ['Gael Garcia Bernal', 'Gael García Bernal'],
  ['Chloe Zhao', 'Chloé Zhao'],
  ['Celine Sciamma', 'Céline Sciamma'],
  ['Mia Hansen-Love', 'Mia Hansen-Løve'],
  ['Alfonso Cuaron', 'Alfonso Cuarón'],
  ['Alejandro G. Inarritu', 'Alejandro González Iñárritu'],
  ['Kim Si-eun', 'Kim Si-eun (actress, born 2000)'],
  ['Lee Joo-young', 'Lee Joo-young (actress, born 1992)'],
]);

const wikipediaSourceUrl = (name) => {
  const title = wikipediaTitleOverrides.get(name) ?? name;
  return `https://en.wikipedia.org/wiki/${encodeURIComponent(title.replaceAll(' ', '_'))}`;
};

const genreForFranchise = (genre) => ({
  spy: 'thriller',
  superhero: 'superhero',
  sports: 'sports',
  mystery: 'mystery',
  family: 'family',
  horror: 'horror',
  crime: 'crime',
  animation: 'animation',
  action: 'action',
  'sci-fi': 'sci-fi',
  fantasy: 'fantasy',
  adventure: 'adventure',
  comedy: 'comedy',
})[genre] ?? 'drama';

const patch = (patches, id, entityType, op, target, payload) => {
  patches.push({ id, modId, entityType, op, ...(target ? { target } : {}), payload });
};

const studios = [
  ['Warner Bros. Pictures', 'United States', 125000000, 92, ['action', 'drama', 'sci-fi'], 'blockbuster', 'conservative'],
  ['Universal Pictures', 'United States', 115000000, 90, ['comedy', 'horror', 'adventure'], 'blockbuster', 'moderate'],
  ['Sony Pictures Entertainment', 'United States', 105000000, 88, ['action', 'comedy', 'drama'], 'blockbuster', 'moderate'],
  ['Paramount Pictures', 'United States', 100000000, 87, ['action', 'drama', 'thriller'], 'franchise', 'conservative'],
  ['The Walt Disney Studios', 'United States', 180000000, 95, ['family', 'animation', 'adventure'], 'franchise', 'conservative'],
  ['Netflix', 'United States', 140000000, 89, ['drama', 'thriller', 'comedy'], 'boutique', 'aggressive'],
  ['Amazon MGM Studios', 'United States', 130000000, 86, ['drama', 'action', 'comedy'], 'blockbuster', 'aggressive'],
  ['Apple Studios', 'United States', 115000000, 84, ['drama', 'biography', 'thriller'], 'prestige', 'moderate'],
  ['A24', 'United States', 35000000, 91, ['drama', 'horror', 'comedy'], 'boutique', 'aggressive'],
  ['Lionsgate', 'United States', 55000000, 82, ['horror', 'action', 'thriller'], 'franchise', 'moderate'],
  ['StudioCanal', 'United Kingdom / France', 45000000, 86, ['drama', 'historical', 'thriller'], 'prestige', 'moderate'],
  ['BBC Film', 'United Kingdom', 25000000, 88, ['drama', 'documentary', 'historical'], 'prestige', 'conservative'],
  ['Toho', 'Japan', 50000000, 90, ['sci-fi', 'horror', 'animation'], 'franchise', 'moderate'],
  ['Pathé', 'France', 40000000, 84, ['drama', 'comedy', 'historical'], 'prestige', 'conservative'],
  ['CJ ENM', 'South Korea', 60000000, 88, ['drama', 'thriller', 'comedy'], 'franchise', 'aggressive'],
  ['Toei Company', 'Japan', 45000000, 86, ['animation', 'action', 'adventure'], 'franchise', 'moderate'],
  ['Shochiku', 'Japan', 30000000, 84, ['drama', 'comedy', 'historical'], 'prestige', 'conservative'],
  ['Studio Ghibli', 'Japan', 35000000, 94, ['animation', 'fantasy', 'family'], 'prestige', 'conservative'],
  ['China Film Group Corporation', 'China', 80000000, 86, ['action', 'historical', 'war'], 'blockbuster', 'moderate'],
  ['Wanda Pictures', 'China', 90000000, 82, ['action', 'adventure', 'drama'], 'blockbuster', 'aggressive'],
  ['Yash Raj Films', 'India', 50000000, 89, ['romance', 'action', 'drama'], 'franchise', 'moderate'],
  ['Dharma Productions', 'India', 40000000, 85, ['romance', 'comedy', 'drama'], 'franchise', 'moderate'],
  ['T-Series Films', 'India', 45000000, 81, ['drama', 'action', 'romance'], 'blockbuster', 'aggressive'],
  ['Reliance Entertainment', 'India', 50000000, 82, ['drama', 'thriller', 'action'], 'blockbuster', 'moderate'],
  ['Gaumont', 'France', 35000000, 85, ['drama', 'comedy', 'thriller'], 'prestige', 'moderate'],
  ['EuropaCorp', 'France', 40000000, 78, ['action', 'thriller', 'sci-fi'], 'franchise', 'aggressive'],
  ['Constantin Film', 'Germany', 35000000, 82, ['drama', 'thriller', 'horror'], 'franchise', 'moderate'],
  ['Nordisk Film', 'Denmark', 30000000, 82, ['drama', 'crime', 'comedy'], 'prestige', 'moderate'],
  ['EON Productions', 'United Kingdom', 65000000, 91, ['action', 'thriller', 'adventure'], 'franchise', 'conservative'],
  ['Lucasfilm', 'United States', 70000000, 93, ['sci-fi', 'adventure', 'fantasy'], 'franchise', 'conservative'],
  ['20th Century Studios', 'United States', 100000000, 88, ['sci-fi', 'drama', 'action'], 'blockbuster', 'moderate'],
  ['DreamWorks Animation', 'United States', 85000000, 87, ['animation', 'comedy', 'family'], 'franchise', 'moderate'],
  ['DC Studios', 'United States', 85000000, 84, ['superhero', 'action', 'drama'], 'franchise', 'aggressive'],
  ['Metro-Goldwyn-Mayer', 'United States', 85000000, 84, ['drama', 'action', 'thriller'], 'franchise', 'moderate'],
  ['Village Roadshow Pictures', 'Australia', 50000000, 80, ['action', 'drama', 'comedy'], 'blockbuster', 'moderate'],
  ['Focus Features', 'United States', 40000000, 87, ['drama', 'romance', 'historical'], 'prestige', 'moderate'],
  ['Bona Film Group', 'China', 40000000, 80, ['action', 'drama', 'historical'], 'blockbuster', 'moderate'],
  ['Kadokawa', 'Japan', 35000000, 83, ['animation', 'fantasy', 'thriller'], 'franchise', 'moderate'],
];

const providers = [
  ['netflix', 'Netflix', 'streaming', 'United States / global', ['drama', 'thriller', 'comedy']],
  ['prime-video', 'Prime Video', 'streaming', 'United States / global', ['action', 'drama', 'comedy']],
  ['apple-tv-plus', 'Apple TV+', 'streaming', 'United States / global', ['drama', 'thriller', 'biography']],
  ['disney-plus', 'Disney+', 'streaming', 'United States / global', ['family', 'animation', 'adventure']],
  ['max', 'Max', 'streaming', 'United States / global', ['drama', 'crime', 'documentary']],
  ['hulu', 'Hulu', 'streaming', 'United States', ['comedy', 'drama', 'horror']],
  ['peacock', 'Peacock', 'streaming', 'United States', ['comedy', 'drama', 'crime']],
  ['paramount-plus', 'Paramount+', 'streaming', 'United States / global', ['action', 'drama', 'sci-fi']],
  ['criterion-channel', 'The Criterion Channel', 'streaming', 'United States / international', ['drama', 'historical', 'documentary']],
  ['shudder', 'Shudder', 'streaming', 'United States / international', ['horror', 'thriller', 'mystery']],
  ['bbc-iplayer', 'BBC iPlayer', 'streaming', 'United Kingdom', ['drama', 'comedy', 'documentary']],
  ['hbo', 'HBO', 'cable', 'United States', ['drama', 'crime', 'historical']],
  ['fx', 'FX', 'cable', 'United States', ['drama', 'comedy', 'crime']],
  ['amc', 'AMC', 'cable', 'United States', ['drama', 'horror', 'thriller']],
  ['iqiyi', 'iQIYI', 'streaming', 'China', ['drama', 'romance', 'thriller']],
  ['tencent-video', 'Tencent Video', 'streaming', 'China', ['drama', 'animation', 'action']],
  ['youku', 'Youku', 'streaming', 'China', ['drama', 'comedy', 'historical']],
  ['viu', 'Viu', 'streaming', 'Hong Kong / Southeast Asia', ['drama', 'romance', 'comedy']],
  ['tving', 'TVING', 'streaming', 'South Korea', ['drama', 'comedy', 'thriller']],
  ['u-next', 'U-NEXT', 'streaming', 'Japan', ['drama', 'animation', 'action']],
  ['sony-liv', 'SonyLIV', 'streaming', 'India', ['drama', 'crime', 'sports']],
  ['jio-hotstar', 'JioHotstar', 'streaming', 'India / Southeast Asia', ['drama', 'family', 'sports']],
  ['mubi', 'MUBI', 'streaming', 'International', ['drama', 'documentary', 'historical']],
  ['canal-plus', 'Canal+', 'streaming', 'France / Europe', ['drama', 'comedy', 'thriller']],
  ['stan', 'Stan', 'streaming', 'Australia', ['drama', 'comedy', 'thriller']],
  ['crave', 'Crave', 'streaming', 'Canada', ['drama', 'comedy', 'documentary']],
  ['zee5', 'ZEE5', 'streaming', 'India', ['drama', 'comedy', 'romance']],
  ['shahid', 'Shahid', 'streaming', 'Middle East / North Africa', ['drama', 'comedy', 'romance']],
];

const mediaSources = [
  ['variety', 'Variety', 'trade_publication', 96, 0, 92, ['drama', 'comedy', 'action', 'thriller'], 1905],
  ['hollywood-reporter', 'The Hollywood Reporter', 'trade_publication', 94, 0, 88, ['drama', 'biography', 'documentary'], 1930],
  ['deadline', 'Deadline', 'blog', 91, -3, 86, ['action', 'thriller', 'superhero'], 2006],
  ['screen-international', 'Screen International', 'trade_publication', 87, 0, 72, ['drama', 'documentary', 'historical'], 1975],
  ['indiewire', 'IndieWire', 'blog', 84, 5, 76, ['drama', 'documentary', 'biography'], 1996],
  ['empire', 'Empire', 'magazine', 79, 8, 78, ['action', 'sci-fi', 'fantasy', 'superhero'], 1989],
  ['fangoria', 'Fangoria', 'magazine', 76, 15, 54, ['horror', 'thriller'], 1979],
  ['new-york-times', 'The New York Times', 'newspaper', 93, -5, 82, ['drama', 'documentary', 'historical'], 1851],
  ['los-angeles-times', 'Los Angeles Times', 'newspaper', 90, -5, 78, ['drama', 'documentary', 'biography'], 1881],
  ['guardian', 'The Guardian', 'newspaper', 88, -8, 75, ['drama', 'documentary', 'historical'], 1821],
  ['bbc-culture', 'BBC Culture', 'tv_network', 89, 0, 80, ['drama', 'documentary', 'historical'], 1922],
  ['rottentomatoes', 'Rotten Tomatoes', 'blog', 78, 0, 84, ['comedy', 'action', 'drama'], 1998],
];

const franchises = [
  ['Star Wars', 'Lucasfilm / Disney', '1977-05-25', 'sci-fi', 'film'],
  ['Star Trek', 'Paramount', '1966-09-08', 'sci-fi', 'tv'],
  ['Marvel Cinematic Universe', 'Marvel Studios / Disney', '2008-05-02', 'superhero', 'comic'],
  ['DC Universe', 'DC Studios / Warner Bros.', '1938-04-18', 'superhero', 'comic'],
  ['Harry Potter', 'Warner Bros.', '1997-06-26', 'fantasy', 'novel'],
  ['The Lord of the Rings', 'Middle-earth Enterprises', '1954-07-29', 'fantasy', 'novel'],
  ['James Bond', 'EON Productions', '1953-04-13', 'spy', 'novel'],
  ['Fast & Furious', 'Universal Pictures', '2001-06-22', 'action', 'film'],
  ['Mission: Impossible', 'Paramount Pictures', '1996-05-22', 'action', 'film'],
  ['Jurassic Park', 'Universal Pictures', '1990-11-30', 'adventure', 'novel'],
  ['Alien', '20th Century Studios', '1979-05-25', 'sci-fi', 'film'],
  ['Blade Runner', 'Warner Bros.', '1982-06-25', 'sci-fi', 'film'],
  ['The Godfather', 'Paramount Pictures', '1969-03-10', 'crime', 'novel'],
  ['Toy Story', 'Pixar / Disney', '1995-11-22', 'animation', 'film'],
  ['Shrek', 'DreamWorks Animation', '2001-05-18', 'animation', 'film'],
  ['Pirates of the Caribbean', 'Disney', '2003-07-09', 'adventure', 'film'],
  ['Indiana Jones', 'Lucasfilm / Paramount', '1981-06-12', 'adventure', 'film'],
  ['Transformers', 'Hasbro / Paramount', '1984-06-01', 'sci-fi', 'toyline'],
  ['Planet of the Apes', '20th Century Studios', '1963-08-01', 'sci-fi', 'novel'],
  ['Rocky', 'Metro-Goldwyn-Mayer', '1976-11-21', 'sports', 'film'],
  ['The Matrix', 'Warner Bros.', '1999-03-31', 'sci-fi', 'film'],
  ['Terminator', 'StudioCanal', '1984-10-26', 'sci-fi', 'film'],
  ['Mad Max', 'Village Roadshow', '1979-04-12', 'action', 'film'],
  ['Ghostbusters', 'Sony Pictures', '1984-06-08', 'comedy', 'film'],
  ['A Nightmare on Elm Street', 'New Line Cinema', '1984-10-30', 'horror', 'film'],
  ['Halloween', 'Compass International', '1978-10-25', 'horror', 'film'],
  ['The Exorcist', 'Warner Bros.', '1971-10-27', 'horror', 'novel'],
  ['Back to the Future', 'Universal Pictures', '1985-07-03', 'sci-fi', 'film'],
  ['Die Hard', '20th Century Studios', '1979-09-01', 'action', 'novel'],
  ['Spider-Man', 'Marvel / Sony Pictures', '1962-08-01', 'superhero', 'comic'],
  ['Godzilla', 'Toho', '1954-11-03', 'sci-fi', 'film'],
  ['Pokémon', 'The Pokémon Company', '1996-02-27', 'fantasy', 'game'],
  ['One Piece', 'Toei Animation', '1997-07-22', 'adventure', 'comic'],
  ['Dragon Ball', 'Toei Animation', '1984-11-20', 'action', 'comic'],
  ['Doraemon', 'Shogakukan', '1969-12-01', 'animation', 'comic'],
  ['Detective Conan', 'Shogakukan', '1994-01-19', 'mystery', 'comic'],
  ['Mobile Suit Gundam', 'Sunrise', '1979-04-07', 'sci-fi', 'tv'],
  ['Sailor Moon', 'Toei Animation', '1991-12-28', 'fantasy', 'comic'],
  ['Ultraman', 'Tsuburaya Productions', '1966-07-17', 'sci-fi', 'tv'],
  ['Lupin the Third', 'TMS Entertainment', '1967-08-10', 'crime', 'comic'],
  ['Asterix', 'Goscinny and Uderzo', '1959-10-29', 'comedy', 'comic'],
  ['The Adventures of Tintin', 'Casterman', '1929-01-10', 'adventure', 'comic'],
  ['Paddington Bear', 'HarperCollins', '1958-10-13', 'family', 'novel'],
  ['Wallace and Gromit', 'Aardman Animations', '1989-11-04', 'comedy', 'animation'],
  ['The Three Musketeers', 'Alexandre Dumas', '1844-03-14', 'adventure', 'novel'],
  ['Baahubali', 'Arka Media Works', '2015-07-10', 'fantasy', 'film'],
  ['Krrish', 'Film Kraft', '2003-08-08', 'superhero', 'film'],
  ['Final Fantasy', 'Square Enix', '1987-12-18', 'fantasy', 'game'],
  ['Resident Evil', 'Capcom', '1996-03-22', 'horror', 'game'],
  ['Super Mario', 'Nintendo', '1985-09-13', 'adventure', 'game'],
  ['The Hunger Games', 'Lionsgate', '2008-09-14', 'sci-fi', 'novel'],
];

const franchiseCharacters = {
  'Star Wars': [['Luke Skywalker', 'lead'], ['Leia Organa', 'supporting'], ['Han Solo', 'supporting'], ['Darth Vader', 'supporting']],
  'Star Trek': [['James T. Kirk', 'lead'], ['Spock', 'supporting'], ['Nyota Uhura', 'supporting'], ['Khan Noonien Singh', 'supporting']],
  'Marvel Cinematic Universe': [['Tony Stark', 'lead'], ['Steve Rogers', 'supporting'], ['Thor', 'supporting'], ['Thanos', 'supporting']],
  'DC Universe': [['Superman', 'lead'], ['Batman', 'supporting'], ['Wonder Woman', 'supporting'], ['Joker', 'supporting']],
  'Harry Potter': [['Harry Potter', 'lead'], ['Hermione Granger', 'supporting'], ['Ron Weasley', 'supporting'], ['Lord Voldemort', 'supporting']],
  'The Lord of the Rings': [['Frodo Baggins', 'lead'], ['Samwise Gamgee', 'supporting'], ['Aragorn', 'supporting'], ['Sauron', 'supporting']],
  'James Bond': [['James Bond', 'lead'], ['M', 'supporting'], ['Q', 'supporting'], ['Ernst Stavro Blofeld', 'supporting']],
  'Fast & Furious': [['Dominic Toretto', 'lead'], ['Brian O’Conner', 'supporting'], ['Letty Ortiz', 'supporting'], ['Cipher', 'supporting']],
  'Mission: Impossible': [['Ethan Hunt', 'lead'], ['Luther Stickell', 'supporting'], ['Benji Dunn', 'supporting'], ['Owen Davian', 'supporting']],
  'Jurassic Park': [['Alan Grant', 'lead'], ['Ellie Sattler', 'supporting'], ['Ian Malcolm', 'supporting'], ['John Hammond', 'supporting']],
  Alien: [['Ellen Ripley', 'lead'], ['Dallas', 'supporting'], ['Ash', 'supporting'], ['Xenomorph', 'supporting']],
  'Blade Runner': [['Rick Deckard', 'lead'], ['Rachael', 'supporting'], ['Roy Batty', 'supporting'], ['K', 'supporting']],
  'The Godfather': [['Michael Corleone', 'lead'], ['Vito Corleone', 'supporting'], ['Sonny Corleone', 'supporting'], ['Kay Adams', 'supporting']],
  'Toy Story': [['Woody', 'lead'], ['Buzz Lightyear', 'supporting'], ['Jessie', 'supporting'], ['Lotso', 'supporting']],
  Shrek: [['Shrek', 'lead'], ['Donkey', 'supporting'], ['Princess Fiona', 'supporting'], ['Lord Farquaad', 'supporting']],
  'Pirates of the Caribbean': [['Jack Sparrow', 'lead'], ['Will Turner', 'supporting'], ['Elizabeth Swann', 'supporting'], ['Davy Jones', 'supporting']],
  'Indiana Jones': [['Indiana Jones', 'lead'], ['Marion Ravenwood', 'supporting'], ['Short Round', 'supporting'], ['René Belloq', 'supporting']],
  Transformers: [['Optimus Prime', 'lead'], ['Bumblebee', 'supporting'], ['Megatron', 'supporting'], ['Starscream', 'supporting']],
  'Planet of the Apes': [['Caesar', 'lead'], ['Cornelius', 'supporting'], ['Dr. Zaius', 'supporting'], ['Koba', 'supporting']],
  Rocky: [['Rocky Balboa', 'lead'], ['Apollo Creed', 'supporting'], ['Adrian Pennino', 'supporting'], ['Clubber Lang', 'supporting']],
  'The Matrix': [['Neo', 'lead'], ['Trinity', 'supporting'], ['Morpheus', 'supporting'], ['Agent Smith', 'supporting']],
  Terminator: [['Sarah Connor', 'lead'], ['T-800', 'supporting'], ['John Connor', 'supporting'], ['T-1000', 'supporting']],
  'Mad Max': [['Max Rockatansky', 'lead'], ['Imperator Furiosa', 'supporting'], ['Immortan Joe', 'supporting'], ['Nux', 'supporting']],
  Ghostbusters: [['Peter Venkman', 'lead'], ['Ray Stantz', 'supporting'], ['Egon Spengler', 'supporting'], ['Winston Zeddemore', 'supporting']],
  'A Nightmare on Elm Street': [['Freddy Krueger', 'lead'], ['Nancy Thompson', 'supporting'], ['Tina Gray', 'supporting'], ['Jesse Walsh', 'supporting']],
  Halloween: [['Michael Myers', 'lead'], ['Laurie Strode', 'supporting'], ['Dr. Samuel Loomis', 'supporting'], ['Jamie Lloyd', 'supporting']],
  'The Exorcist': [['Regan MacNeil', 'lead'], ['Chris MacNeil', 'supporting'], ['Father Damien Karras', 'supporting'], ['Pazuzu', 'supporting']],
  'Back to the Future': [['Marty McFly', 'lead'], ['Emmett “Doc” Brown', 'supporting'], ['Jennifer Parker', 'supporting'], ['Biff Tannen', 'supporting']],
  'Die Hard': [['John McClane', 'lead'], ['Holly Gennero', 'supporting'], ['Al Powell', 'supporting'], ['Hans Gruber', 'supporting']],
  'Spider-Man': [['Peter Parker', 'lead'], ['Mary Jane Watson', 'supporting'], ['Miles Morales', 'supporting'], ['Green Goblin', 'supporting']],
  Godzilla: [['Godzilla', 'lead'], ['Mothra', 'supporting'], ['King Ghidorah', 'supporting'], ['Rodan', 'supporting']],
  Pokémon: [['Ash Ketchum', 'lead'], ['Pikachu', 'supporting'], ['Misty', 'supporting'], ['Jessie', 'supporting']],
  'One Piece': [['Monkey D. Luffy', 'lead'], ['Roronoa Zoro', 'supporting'], ['Nami', 'supporting'], ['Marshall D. Teach', 'supporting']],
  'Dragon Ball': [['Goku', 'lead'], ['Vegeta', 'supporting'], ['Bulma', 'supporting'], ['Frieza', 'supporting']],
  Doraemon: [['Doraemon', 'lead'], ['Nobita Nobi', 'supporting'], ['Shizuka Minamoto', 'supporting'], ['Takeshi “Gian” Gouda', 'supporting']],
  'Detective Conan': [['Conan Edogawa', 'lead'], ['Ran Mouri', 'supporting'], ['Kogoro Mouri', 'supporting'], ['Vermouth', 'supporting']],
  'Mobile Suit Gundam': [['Amuro Ray', 'lead'], ['Char Aznable', 'supporting'], ['Sayla Mass', 'supporting'], ['Bright Noa', 'supporting']],
  'Sailor Moon': [['Usagi Tsukino', 'lead'], ['Ami Mizuno', 'supporting'], ['Mamoru Chiba', 'supporting'], ['Queen Beryl', 'supporting']],
  Ultraman: [['Shin Hayata', 'lead'], ['Dan Moroboshi', 'supporting'], ['Ultraman', 'supporting'], ['Alien Baltan', 'supporting']],
  'Lupin the Third': [['Arsène Lupin III', 'lead'], ['Daisuke Jigen', 'supporting'], ['Goemon Ishikawa XIII', 'supporting'], ['Fujiko Mine', 'supporting']],
  Asterix: [['Asterix', 'lead'], ['Obelix', 'supporting'], ['Getafix', 'supporting'], ['Julius Caesar', 'supporting']],
  'The Adventures of Tintin': [['Tintin', 'lead'], ['Captain Haddock', 'supporting'], ['Snowy', 'supporting'], ['Professor Calculus', 'supporting']],
  'Paddington Bear': [['Paddington Bear', 'lead'], ['Henry Brown', 'supporting'], ['Judy Brown', 'supporting'], ['Aunt Lucy', 'supporting']],
  'Wallace and Gromit': [['Wallace', 'lead'], ['Gromit', 'supporting'], ['Feathers McGraw', 'supporting'], ['Shaun the Sheep', 'supporting']],
  'The Three Musketeers': [['d’Artagnan', 'lead'], ['Athos', 'supporting'], ['Porthos', 'supporting'], ['Aramis', 'supporting']],
  Baahubali: [['Amarendra Baahubali', 'lead'], ['Mahendra Baahubali', 'supporting'], ['Devasena', 'supporting'], ['Bhallaladeva', 'supporting']],
  Krrish: [['Krishna Mehra', 'lead'], ['Rohit Mehra', 'supporting'], ['Priya', 'supporting'], ['Kaal', 'supporting']],
  'Final Fantasy': [['Cloud Strife', 'lead'], ['Tifa Lockhart', 'supporting'], ['Aerith Gainsborough', 'supporting'], ['Sephiroth', 'supporting']],
  'Resident Evil': [['Jill Valentine', 'lead'], ['Chris Redfield', 'supporting'], ['Leon S. Kennedy', 'supporting'], ['Albert Wesker', 'supporting']],
  'Super Mario': [['Mario', 'lead'], ['Luigi', 'supporting'], ['Princess Peach', 'supporting'], ['Bowser', 'supporting']],
  'The Hunger Games': [['Katniss Everdeen', 'lead'], ['Peeta Mellark', 'supporting'], ['Gale Hawthorne', 'supporting'], ['President Snow', 'supporting']],
};

const awardShows = [
  ['academy-awards', 'Academy Awards', 'film', 2, 8, 10, 85],
  ['golden-globes', 'Golden Globes', 'film', 1, 3, 5, 78],
  ['bafta-film-awards', 'BAFTA Film Awards', 'film', 5, 11, 10, 82],
  ['cannes-film-festival', 'Cannes Film Festival', 'film', 18, 21, 5, 92],
  ['venice-film-festival', 'Venice International Film Festival', 'film', 34, 36, 5, 88],
  ['berlinale', 'Berlin International Film Festival', 'film', 7, 10, 5, 86],
  ['critics-choice-awards', 'Critics Choice Awards', 'film', 1, 4, 8, 72],
  ['screen-actors-guild-awards', 'Screen Actors Guild Awards', 'film', 4, 8, 10, 74],
  ['directors-guild-awards', 'Directors Guild of America Awards', 'film', 7, 9, 8, 78],
  ['writers-guild-awards', 'Writers Guild of America Awards', 'film', 7, 10, 8, 76],
  ['emmy-awards', 'Primetime Emmy Awards', 'tv', 35, 38, 6, 90],
  ['bafta-tv-awards', 'BAFTA TV Awards', 'tv', 20, 23, 6, 80],
  ['cesar-awards', 'César Awards', 'film', 7, 10, 8, 78],
  ['goya-awards', 'Goya Awards', 'film', 5, 9, 8, 75],
  ['japan-academy-film-prize', 'Japan Academy Film Prize', 'film', 8, 12, 8, 76],
  ['hong-kong-film-awards', 'Hong Kong Film Awards', 'film', 12, 16, 8, 74],
  ['blue-dragon-film-awards', 'Blue Dragon Film Awards', 'film', 42, 46, 8, 74],
  ['filmfare-awards', 'Filmfare Awards', 'film', 5, 9, 8, 72],
];

const talentActors = [
  ['Marlon Brando', 1924, 'Male', 'White', 'United States', ['drama']],
  ['Humphrey Bogart', 1899, 'Male', 'White', 'United States', ['drama', 'crime']],
  ['James Stewart', 1908, 'Male', 'White', 'United States', ['drama', 'comedy']],
  ['Katharine Hepburn', 1907, 'Female', 'White', 'United States', ['drama', 'comedy']],
  ['Audrey Hepburn', 1929, 'Female', 'White', 'United Kingdom', ['drama', 'romance']],
  ['Sidney Poitier', 1927, 'Male', 'Black', 'Bahamas / United States', ['drama']],
  ['Jack Nicholson', 1937, 'Male', 'White', 'United States', ['drama', 'comedy']],
  ['Robert De Niro', 1943, 'Male', 'White', 'United States', ['crime', 'drama']],
  ['Al Pacino', 1940, 'Male', 'White', 'United States', ['crime', 'drama']],
  ['Dustin Hoffman', 1937, 'Male', 'White', 'United States', ['drama', 'comedy']],
  ['Meryl Streep', 1949, 'Female', 'White', 'United States', ['drama', 'comedy']],
  ['Daniel Day-Lewis', 1957, 'Male', 'White', 'United Kingdom / Ireland', ['drama']],
  ['Morgan Freeman', 1937, 'Male', 'Black', 'United States', ['drama']],
  ['Denzel Washington', 1954, 'Male', 'Black', 'United States', ['drama', 'crime']],
  ['Tom Hanks', 1956, 'Male', 'White', 'United States', ['drama', 'comedy']],
  ['Anthony Hopkins', 1937, 'Male', 'White', 'United Kingdom', ['drama', 'thriller']],
  ['Helen Mirren', 1945, 'Female', 'White', 'United Kingdom', ['drama']],
  ['Juliette Binoche', 1964, 'Female', 'White', 'France', ['drama', 'romance']],
  ['Penelope Cruz', 1974, 'Female', 'Mixed', 'Spain', ['drama', 'romance']],
  ['Cate Blanchett', 1969, 'Female', 'White', 'Australia', ['drama', 'fantasy']],
  ['Nicole Kidman', 1967, 'Female', 'White', 'Australia / United States', ['drama', 'thriller']],
  ['Judi Dench', 1934, 'Female', 'White', 'United Kingdom', ['drama']],
  ['Emma Thompson', 1959, 'Female', 'White', 'United Kingdom', ['drama', 'comedy']],
  ['Viola Davis', 1965, 'Female', 'Black', 'United States', ['drama']],
  ['Michelle Yeoh', 1962, 'Female', 'Asian', 'Malaysia', ['action', 'drama']],
  ['Mahershala Ali', 1974, 'Male', 'Black', 'United States', ['drama']],
  ['Daniel Kaluuya', 1989, 'Male', 'Black', 'United Kingdom', ['drama', 'thriller']],
  ['Leonardo DiCaprio', 1974, 'Male', 'White', 'United States', ['drama', 'thriller']],
  ['Brad Pitt', 1963, 'Male', 'White', 'United States', ['drama', 'action']],
  ['George Clooney', 1961, 'Male', 'White', 'United States', ['drama', 'comedy']],
  ['Matt Damon', 1970, 'Male', 'White', 'United States', ['action', 'drama']],
  ['Christian Bale', 1974, 'Male', 'White', 'United Kingdom', ['drama', 'action']],
  ['Michael B. Jordan', 1987, 'Male', 'Black', 'United States', ['action', 'drama']],
  ['Ryan Gosling', 1980, 'Male', 'White', 'Canada', ['drama', 'romance']],
  ['Adam Sandler', 1966, 'Male', 'White', 'United States', ['comedy', 'drama']],
  ['Toni Collette', 1972, 'Female', 'White', 'Australia', ['drama', 'horror']],
  ['Frances McDormand', 1957, 'Female', 'White', 'United States', ['drama', 'comedy']],
  ['Amy Adams', 1974, 'Female', 'White', 'United States', ['drama', 'comedy']],
  ['Sandra Huller', 1978, 'Female', 'White', 'Germany', ['drama']],
  ['Golshifteh Farahani', 1983, 'Female', 'Middle Eastern', 'Iran / France', ['drama']],
  ['Park So-dam', 1991, 'Female', 'Asian', 'South Korea', ['drama', 'thriller']],
  ['Song Kang-ho', 1967, 'Male', 'Asian', 'South Korea', ['drama', 'thriller']],
  ['Tilda Swinton', 1960, 'Female', 'White', 'United Kingdom', ['drama', 'fantasy']],
  ['Gael Garcia Bernal', 1978, 'Male', 'Latino', 'Mexico', ['drama', 'comedy']],
  ['Joaquin Phoenix', 1974, 'Male', 'Latino', 'United States', ['drama']],
  ['Charlize Theron', 1975, 'Female', 'White', 'South Africa / United States', ['action', 'drama']],
  ['Harrison Ford', 1942, 'Male', 'White', 'United States', ['action', 'adventure']],
  ['Carrie Fisher', 1956, 'Female', 'White', 'United States', ['sci-fi', 'comedy']],
  ['Sigourney Weaver', 1949, 'Female', 'White', 'United States', ['sci-fi', 'horror']],
  ['Keanu Reeves', 1964, 'Male', 'Mixed', 'Canada', ['action', 'sci-fi']],
];

const talentDirectors = [
  ['Martin Scorsese', 1942, 'Male', 'White', 'United States', ['crime', 'drama']],
  ['Steven Spielberg', 1946, 'Male', 'White', 'United States', ['adventure', 'drama']],
  ['Francis Ford Coppola', 1939, 'Male', 'White', 'United States', ['crime', 'drama']],
  ['Stanley Kubrick', 1928, 'Male', 'White', 'United States', ['sci-fi', 'drama']],
  ['Alfred Hitchcock', 1899, 'Male', 'White', 'United Kingdom', ['thriller', 'mystery']],
  ['Akira Kurosawa', 1910, 'Male', 'Asian', 'Japan', ['drama', 'action']],
  ['Ingmar Bergman', 1918, 'Male', 'White', 'Sweden', ['drama']],
  ['Federico Fellini', 1920, 'Male', 'White', 'Italy', ['drama', 'comedy']],
  ['Satyajit Ray', 1921, 'Male', 'Asian', 'India', ['drama']],
  ['Jean-Luc Godard', 1930, 'Male', 'White', 'France', ['drama']],
  ['Yasujiro Ozu', 1903, 'Male', 'Asian', 'Japan', ['drama']],
  ['Hayao Miyazaki', 1941, 'Male', 'Asian', 'Japan', ['animation', 'adventure']],
  ['Bong Joon-ho', 1969, 'Male', 'Asian', 'South Korea', ['thriller', 'drama']],
  ['Park Chan-wook', 1963, 'Male', 'Asian', 'South Korea', ['thriller', 'crime']],
  ['Hirokazu Kore-eda', 1962, 'Male', 'Asian', 'Japan', ['drama']],
  ['Claire Denis', 1946, 'Female', 'White', 'France', ['drama']],
  ['Jane Campion', 1954, 'Female', 'White', 'New Zealand', ['drama']],
  ['Kathryn Bigelow', 1951, 'Female', 'White', 'United States', ['action', 'thriller']],
  ['Greta Gerwig', 1983, 'Female', 'White', 'United States', ['drama', 'comedy']],
  ['Chloe Zhao', 1982, 'Female', 'Asian', 'China / United States', ['drama']],
  ['Emerald Fennell', 1985, 'Female', 'White', 'United Kingdom', ['drama', 'thriller']],
  ['Celine Sciamma', 1978, 'Female', 'White', 'France', ['drama', 'romance']],
  ['Mia Hansen-Love', 1981, 'Female', 'White', 'France', ['drama']],
  ['Lucrecia Martel', 1966, 'Female', 'Latino', 'Argentina', ['drama', 'mystery']],
  ['Nadine Labaki', 1974, 'Female', 'Middle Eastern', 'Lebanon', ['drama', 'comedy']],
  ['Nuri Bilge Ceylan', 1959, 'Male', 'Middle Eastern', 'Turkiye', ['drama']],
  ['Asghar Farhadi', 1972, 'Male', 'Middle Eastern', 'Iran', ['drama']],
  ['Denis Villeneuve', 1967, 'Male', 'White', 'Canada', ['sci-fi', 'thriller']],
  ['Christopher Nolan', 1970, 'Male', 'White', 'United Kingdom / United States', ['sci-fi', 'thriller']],
  ['David Fincher', 1962, 'Male', 'White', 'United States', ['thriller', 'crime']],
  ['Ridley Scott', 1937, 'Male', 'White', 'United Kingdom', ['sci-fi', 'historical']],
  ['James Cameron', 1954, 'Male', 'White', 'Canada', ['action', 'sci-fi']],
  ['Peter Jackson', 1961, 'Male', 'White', 'New Zealand', ['fantasy', 'adventure']],
  ['George Miller', 1945, 'Male', 'White', 'Australia', ['action', 'adventure']],
  ['Guillermo del Toro', 1964, 'Male', 'Latino', 'Mexico', ['fantasy', 'horror']],
  ['Alfonso Cuaron', 1961, 'Male', 'Latino', 'Mexico', ['drama', 'sci-fi']],
  ['Alejandro G. Inarritu', 1963, 'Male', 'Latino', 'Mexico', ['drama']],
  ['Spike Lee', 1957, 'Male', 'Black', 'United States', ['drama', 'comedy']],
  ['Jordan Peele', 1979, 'Male', 'Black', 'United States', ['horror', 'thriller']],
  ['Barry Jenkins', 1979, 'Male', 'Black', 'United States', ['drama']],
  ['Ryan Coogler', 1986, 'Male', 'Black', 'United States', ['action', 'drama']],
  ['Ava DuVernay', 1972, 'Female', 'Black', 'United States', ['drama', 'documentary']],
  ['Steve McQueen', 1969, 'Male', 'Black', 'United Kingdom', ['drama']],
  ['Ang Lee', 1954, 'Male', 'Asian', 'Taiwan / United States', ['drama', 'action']],
  ['Zhang Yimou', 1951, 'Male', 'Asian', 'China', ['historical', 'drama']],
  ['Wong Kar-wai', 1958, 'Male', 'Asian', 'Hong Kong', ['drama', 'romance']],
  ['John Carpenter', 1948, 'Male', 'White', 'United States', ['horror', 'sci-fi']],
  ['Robert Zemeckis', 1952, 'Male', 'White', 'United States', ['adventure', 'comedy']],
  ['Ron Howard', 1954, 'Male', 'White', 'United States', ['drama', 'biography']],
  ['Quentin Tarantino', 1963, 'Male', 'White', 'United States', ['crime', 'drama']],
];

const indieActors = [
  ['Greta Lee', 1983, 'Female', 'United States', ['drama', 'comedy'], 72],
  ['Jessie Buckley', 1989, 'Female', 'Ireland', ['drama', 'musical'], 75],
  ['Paul Mescal', 1996, 'Male', 'Ireland', ['drama', 'romance'], 73],
  ['Barry Keoghan', 1992, 'Male', 'Ireland', ['drama', 'thriller'], 74],
  ['Jesse Plemons', 1988, 'Male', 'United States', ['drama', 'crime'], 72],
  ['Hong Chau', 1979, 'Female', 'United States', ['drama', 'comedy'], 70],
  ['Brian Tyree Henry', 1982, 'Male', 'United States', ['drama', 'comedy'], 71],
  ['Danielle Deadwyler', 1982, 'Female', 'United States', ['drama', 'thriller'], 70],
  ['André Holland', 1979, 'Male', 'United States', ['drama', 'romance'], 68],
  ['Ruth Negga', 1981, 'Female', 'Ireland / Ethiopia', ['drama', 'romance'], 70],
  ['Dev Patel', 1990, 'Male', 'United Kingdom', ['drama', 'action'], 74],
  ['Riz Ahmed', 1982, 'Male', 'United Kingdom', ['drama', 'thriller'], 73],
  ['LaKeith Stanfield', 1991, 'Male', 'United States', ['drama', 'comedy'], 70],
  ['Carrie Coon', 1981, 'Female', 'United States', ['drama', 'thriller'], 72],
  ['Jodie Comer', 1993, 'Female', 'United Kingdom', ['drama', 'thriller'], 75],
  ['Olivia Cooke', 1993, 'Female', 'United Kingdom', ['drama', 'fantasy'], 70],
  ['Ayo Edebiri', 1995, 'Female', 'United States', ['comedy', 'drama'], 68],
  ['Rachel Sennott', 1995, 'Female', 'United States', ['comedy', 'drama'], 65],
  ['Rajkummar Rao', 1984, 'Male', 'India', ['drama', 'comedy'], 70],
  ['Konkona Sen Sharma', 1979, 'Female', 'India', ['drama', 'comedy'], 72],
  ['Park Hae-soo', 1981, 'Male', 'South Korea', ['drama', 'thriller'], 68],
  ['Bae Doona', 1979, 'Female', 'South Korea', ['drama', 'sci-fi'], 72],
  ['Sakura Ando', 1986, 'Female', 'Japan', ['drama', 'crime'], 68],
  ['Nahuel Pérez Biscayart', 1986, 'Male', 'Argentina', ['drama', 'romance'], 65],
  ['Vicky Krieps', 1983, 'Female', 'Luxembourg', ['drama', 'romance'], 70],
  ['Noémie Merlant', 1988, 'Female', 'France', ['drama', 'romance'], 68],
  ['Tessa Thompson', 1983, 'Female', 'United States', ['drama', 'sci-fi'], 74],
  ['Sterling K. Brown', 1976, 'Male', 'United States', ['drama', 'comedy'], 73],
  ['Jharrel Jerome', 1997, 'Male', 'United States', ['drama', 'crime'], 65],
  ['Daisy Edgar-Jones', 1998, 'Female', 'United Kingdom', ['drama', 'romance'], 68],
];

const indieDirectors = [
  ['Sean Baker', 1971, 'Male', 'United States', ['drama', 'comedy'], 74],
  ['Kelly Reichardt', 1964, 'Female', 'United States', ['drama'], 73],
  ['Lulu Wang', 1983, 'Female', 'United States', ['drama', 'comedy'], 70],
  ['Andrew Haigh', 1973, 'Male', 'United Kingdom', ['drama', 'romance'], 69],
  ['Celine Song', 1988, 'Female', 'Canada / South Korea', ['drama', 'romance'], 68],
  ['Charlotte Wells', 1987, 'Female', 'United Kingdom', ['drama'], 62],
  ['Alice Rohrwacher', 1981, 'Female', 'Italy', ['drama', 'fantasy'], 70],
  ['Joachim Trier', 1974, 'Male', 'Norway', ['drama', 'comedy'], 72],
  ['Ryusuke Hamaguchi', 1978, 'Male', 'Japan', ['drama', 'romance'], 72],
  ['Ritesh Batra', 1979, 'Male', 'India', ['drama', 'romance'], 66],
  ['Zoya Akhtar', 1972, 'Female', 'India', ['drama', 'comedy'], 71],
  ['Anurag Kashyap', 1972, 'Male', 'India', ['crime', 'drama'], 73],
  ['Vikramaditya Motwane', 1976, 'Male', 'India', ['drama', 'thriller'], 68],
  ['Payal Kapadia', 1986, 'Female', 'India', ['drama'], 65],
  ['Chaitanya Tamhane', 1987, 'Male', 'India', ['drama'], 65],
  ['Kleber Mendonça Filho', 1968, 'Male', 'Brazil', ['drama', 'thriller'], 72],
  ['Pablo Larraín', 1976, 'Male', 'Chile', ['drama', 'biography'], 74],
  ['Mati Diop', 1982, 'Female', 'France / Senegal', ['drama', 'fantasy'], 68],
  ['Wanuri Kahiu', 1980, 'Female', 'Kenya', ['drama', 'romance'], 65],
  ['Jayro Bustamante', 1977, 'Male', 'Guatemala', ['drama', 'thriller'], 65],
];

const lesserKnownActors = [
  ['Aisling Franciosi', 1993, 'Female', 'Ireland / Italy', ['drama', 'thriller'], 50, 700000, 'https://en.wikipedia.org/wiki/Aisling_Franciosi'],
  ['Chhaya Kadam', 1975, 'Female', 'India', ['drama', 'comedy'], 42, 450000, 'https://en.wikipedia.org/wiki/Chhaya_Kadam'],
  ['Dolly de Leon', 1969, 'Female', 'Philippines', ['drama', 'comedy'], 48, 850000, 'https://en.wikipedia.org/wiki/Dolly_de_Leon'],
  ['Hattie Morahan', 1978, 'Female', 'United Kingdom', ['drama', 'thriller'], 45, 700000, 'https://en.wikipedia.org/wiki/Hattie_Morahan'],
  ['Havana Rose Liu', 1997, 'Female', 'United States', ['drama', 'comedy'], 42, 250000, 'https://en.wikipedia.org/wiki/Havana_Rose_Liu'],
  ['Laure Calamy', 1974, 'Female', 'France', ['drama', 'comedy'], 48, 850000, 'https://en.wikipedia.org/wiki/Laure_Calamy'],
  ['Maeve Jinkings', 1976, 'Female', 'Brazil', ['drama'], 42, 450000, 'https://en.wikipedia.org/wiki/Maeve_Jinkings'],
  ['Mark Eydelshteyn', 2002, 'Male', 'Russia', ['drama', 'comedy'], 42, 250000, 'https://en.wikipedia.org/wiki/Mark_Eydelshteyn'],
  ['Mylene Dizon', 1976, 'Female', 'Philippines', ['drama', 'romance'], 42, 400000, 'https://en.wikipedia.org/wiki/Mylene_Dizon'],
  ['Monica Dolan', 1969, 'Female', 'United Kingdom', ['drama', 'crime'], 48, 800000, 'https://en.wikipedia.org/wiki/Monica_Dolan'],
  ['Niamh Algar', 1992, 'Female', 'Ireland', ['drama', 'thriller'], 48, 750000, 'https://en.wikipedia.org/wiki/Niamh_Algar'],
  ["Odessa A'zion", 2000, 'Female', 'United States', ['drama', 'comedy'], 48, 800000, 'https://en.wikipedia.org/wiki/Odessa_A%27zion'],
  ['Sophie Nélisse', 2000, 'Female', 'Canada', ['drama', 'thriller'], 45, 750000, 'https://en.wikipedia.org/wiki/Sophie_N%C3%A9lisse'],
  ['Sunita Mani', 1986, 'Female', 'United States', ['comedy', 'drama'], 42, 550000, 'https://en.wikipedia.org/wiki/Sunita_Mani'],
  ['Talia Ryder', 2002, 'Female', 'United States', ['drama', 'romance'], 42, 500000, 'https://en.wikipedia.org/wiki/Talia_Ryder'],
  ['Taylor Russell', 1994, 'Female', 'Canada', ['drama', 'thriller'], 52, 950000, 'https://en.wikipedia.org/wiki/Taylor_Russell'],
  ['Théodore Pellerin', 1997, 'Male', 'Canada', ['drama', 'thriller'], 45, 700000, 'https://en.wikipedia.org/wiki/Th%C3%A9odore_Pellerin'],
  ['Anjana Vasan', 1987, 'Female', 'Singapore / United Kingdom', ['comedy', 'drama'], 45, 700000, 'https://en.wikipedia.org/wiki/Anjana_Vasan'],
  ['Cailee Spaeny', 1998, 'Female', 'United States', ['drama', 'thriller'], 52, 950000, 'https://en.wikipedia.org/wiki/Cailee_Spaeny'],
  ['Daryl McCormack', 1993, 'Male', 'Ireland', ['drama', 'comedy'], 48, 900000, 'https://en.wikipedia.org/wiki/Daryl_McCormack'],
  ['Fionn Whitehead', 1997, 'Male', 'United Kingdom', ['drama', 'thriller'], 45, 700000, 'https://en.wikipedia.org/wiki/Fionn_Whitehead'],
  ['Lola Petticrew', 1995, 'Female', 'Ireland', ['drama', 'romance'], 42, 600000, 'https://en.wikipedia.org/wiki/Lola_Petticrew'],
  ['Erin Kellyman', 1998, 'Female', 'United Kingdom', ['action', 'drama'], 42, 650000, 'https://en.wikipedia.org/wiki/Erin_Kellyman'],
  ['India Amarteifio', 2001, 'Female', 'United Kingdom', ['drama', 'historical'], 42, 650000, 'https://en.wikipedia.org/wiki/India_Amarteifio'],
  ['Sophie Thatcher', 2000, 'Female', 'United States', ['drama', 'horror'], 48, 850000, 'https://en.wikipedia.org/wiki/Sophie_Thatcher'],
  ["Celeste O'Connor", 1998, undefined, 'United States (Burundi-born)', ['drama', 'thriller'], 40, 200000, 'https://en.wikipedia.org/wiki/Celeste_O%27Connor'],
  ['Yasmin Finney', 2003, 'Female', 'United Kingdom', ['drama', 'romance'], 38, 180000, 'https://en.wikipedia.org/wiki/Yasmin_Finney'],
  ["Emma D'Arcy", 1992, undefined, 'United Kingdom', ['drama', 'fantasy'], 52, 950000, 'https://en.wikipedia.org/wiki/Emma_D%27Arcy'],
  ['Mia Goth', 1993, 'Female', 'United Kingdom', ['drama', 'horror'], 55, 950000, 'https://en.wikipedia.org/wiki/Mia_Goth'],
  ['Renate Reinsve', 1987, 'Female', 'Norway', ['drama', 'romance'], 55, 950000, 'https://en.wikipedia.org/wiki/Renate_Reinsve'],
];

const lesserKnownDirectors = [
  ['Emma Seligman', 1995, 'Female', 'Canada', ['comedy', 'drama'], 45, 250000, 'https://en.wikipedia.org/wiki/Emma_Seligman'],
  ['Estibaliz Urresola Solaguren', 1984, 'Female', 'Spain', ['drama'], 42, 250000, 'https://en.wikipedia.org/wiki/Estibaliz_Urresola_Solaguren'],
  ['Jane Schoenbrun', 1987, undefined, 'United States', ['drama', 'horror'], 48, 650000, 'https://en.wikipedia.org/wiki/Jane_Schoenbrun'],
  ['Kanu Behl', 1980, 'Male', 'India', ['drama', 'crime'], 42, 500000, 'https://en.wikipedia.org/wiki/Kanu_Behl'],
  ['Lila Avilés', 1982, 'Female', 'Mexico', ['drama'], 45, 550000, 'https://en.wikipedia.org/wiki/Lila_Avil%C3%A9s'],
  ['Molly Manning Walker', 1993, 'Female', 'United Kingdom', ['drama'], 45, 600000, 'https://en.wikipedia.org/wiki/Molly_Manning_Walker'],
  ['Neeraj Ghaywan', 1980, 'Male', 'India', ['drama'], 48, 750000, 'https://en.wikipedia.org/wiki/Neeraj_Ghaywan'],
  ['Raven Jackson', 1990, 'Female', 'United States', ['drama'], 40, 250000, 'https://en.wikipedia.org/wiki/Raven_Jackson'],
  ['Savanah Leaf', 1993, 'Female', 'United Kingdom / United States', ['drama'], 42, 500000, 'https://en.wikipedia.org/wiki/Savanah_Leaf'],
  ['Sofia Alaoui', 1990, 'Female', 'France / Morocco', ['drama', 'sci-fi'], 40, 250000, 'https://en.wikipedia.org/wiki/Sofia_Alaoui'],
  ['Srijit Mukherji', 1977, 'Male', 'India', ['drama', 'thriller'], 46, 800000, 'https://en.wikipedia.org/wiki/Srijit_Mukherji'],
  ['Valentina Maurel', 1988, 'Female', 'Costa Rica / France', ['drama'], 40, 200000, 'https://en.wikipedia.org/wiki/Valentina_Maurel'],
  ['Chinonye Chukwu', 1985, 'Female', 'Nigeria / United States', ['drama'], 48, 750000, 'https://en.wikipedia.org/wiki/Chinonye_Chukwu'],
  ['Emma Tammi', 1982, 'Female', 'United States', ['horror', 'thriller'], 45, 700000, 'https://en.wikipedia.org/wiki/Emma_Tammi'],
  ['Nandita Das', 1969, 'Female', 'India', ['drama'], 52, 850000, 'https://en.wikipedia.org/wiki/Nandita_Das'],
  ['Gauri Shinde', 1974, 'Female', 'India', ['drama', 'comedy'], 50, 850000, 'https://en.wikipedia.org/wiki/Gauri_Shinde'],
  ['Sarah Gavron', 1970, 'Female', 'United Kingdom', ['drama'], 50, 850000, 'https://en.wikipedia.org/wiki/Sarah_Gavron'],
  ['Sophie Hyde', 1977, 'Female', 'Australia', ['drama', 'comedy'], 50, 850000, 'https://en.wikipedia.org/wiki/Sophie_Hyde'],
  ['Debra Granik', 1963, 'Female', 'United States', ['drama'], 55, 950000, 'https://en.wikipedia.org/wiki/Debra_Granik'],
  ['Gina Prince-Bythewood', 1969, 'Female', 'United States', ['drama', 'action'], 58, 950000, 'https://en.wikipedia.org/wiki/Gina_Prince-Bythewood'],
];

const additionalActors = [
  ['Annie Murphy', 1986, 'Female', 'Canada', ['comedy', 'drama'], 48, 1500000],
  ['Jasmin Savoy Brown', 1994, undefined, 'United States', ['drama', 'horror'], 43, 850000],
  ['Joe Alwyn', 1991, 'Male', 'United Kingdom', ['drama', 'romance'], 55, 1800000],
  ['Marta Nieto', 1982, 'Female', 'Spain', ['drama', 'thriller'], 45, 750000],
  ['Bella Ramsey', 2003, undefined, 'United Kingdom', ['drama', 'fantasy'], 62, 2500000],
  ['Radhika Apte', 1985, 'Female', 'India', ['drama', 'thriller'], 55, 1400000],
  ['Sanya Malhotra', 1992, 'Female', 'India', ['drama', 'comedy'], 48, 950000],
  ['Nimrat Kaur', 1982, 'Female', 'India', ['drama', 'thriller'], 48, 950000],
  ['Richa Chadha', 1986, 'Female', 'India', ['drama', 'comedy'], 50, 1200000],
  ['Jim Sarbh', 1987, 'Male', 'India', ['drama', 'thriller'], 50, 950000],
  ['Ali Fazal', 1986, 'Male', 'India', ['drama', 'action'], 52, 1400000],
  ['Jeon Jong-seo', 1994, 'Female', 'South Korea', ['drama', 'thriller'], 52, 1300000],
  ['Kim Si-eun', 2000, 'Female', 'South Korea', ['drama', 'romance'], 38, 350000],
  ['Lee Joo-young', 1992, 'Female', 'South Korea', ['drama', 'crime'], 43, 650000],
  ['Go Min-si', 1995, 'Female', 'South Korea', ['drama', 'thriller'], 48, 850000],
  ['Esom', 1990, 'Female', 'South Korea', ['drama', 'romance'], 45, 800000],
  ['Rinko Kikuchi', 1981, 'Female', 'Japan', ['drama', 'sci-fi'], 58, 1800000],
  ['Eliza Scanlen', 1999, 'Female', 'Australia', ['drama', 'thriller'], 52, 1200000],
  ['Angourie Rice', 2001, 'Female', 'Australia', ['drama', 'comedy'], 48, 950000],
  ['Thomasin McKenzie', 2000, 'Female', 'New Zealand', ['drama', 'historical'], 58, 1800000],
  ['Yerin Ha', 1998, 'Female', 'Australia', ['drama', 'romance'], 44, 850000],
  ['Aisha Dee', 1993, 'Female', 'Australia', ['comedy', 'drama'], 43, 750000],
  ['Juno Temple', 1989, 'Female', 'United Kingdom', ['drama', 'comedy'], 60, 2200000],
  ['Adria Arjona', 1992, 'Female', 'United States', ['drama', 'action'], 58, 2000000],
  ['Mary Elizabeth Winstead', 1984, 'Female', 'United States', ['drama', 'action'], 60, 2200000],
  ['Andrea Riseborough', 1981, 'Female', 'United Kingdom', ['drama', 'thriller'], 62, 2500000],
  ['Sophie Okonedo', 1968, 'Female', 'United Kingdom', ['drama', 'historical'], 62, 2000000],
  ['Letitia Wright', 1993, 'Female', 'Guyana / United Kingdom', ['drama', 'action'], 62, 2500000],
  ['Wunmi Mosaku', 1986, 'Female', 'Nigeria / United Kingdom', ['drama', 'thriller'], 58, 1800000],
  ['Jessie Mei Li', 1995, 'Female', 'United Kingdom', ['drama', 'fantasy'], 48, 950000],
  ['Thuso Mbedu', 1991, 'Female', 'South Africa', ['drama', 'historical'], 55, 1500000],
  ['Sheila Atim', 1991, 'Female', 'Uganda', ['drama', 'musical'], 48, 950000],
  ['Ncuti Gatwa', 1992, 'Male', 'Rwanda / United Kingdom', ['comedy', 'drama'], 64, 2800000],
  ['Marsha Timothy', 1979, 'Female', 'Indonesia', ['drama', 'thriller'], 48, 750000],
  ['Tara Basro', 1990, 'Female', 'Indonesia', ['drama', 'horror'], 48, 850000],
  ['Putri Marino', 1993, 'Female', 'Indonesia', ['drama', 'romance'], 45, 750000],
  ['Bruna Linzmeyer', 1992, 'Female', 'Brazil', ['drama', 'romance'], 48, 800000],
  ['Bárbara Lennie', 1984, 'Female', 'Spain', ['drama', 'thriller'], 58, 1600000],
  ['Carla Juri', 1985, 'Female', 'Switzerland', ['drama', 'thriller'], 52, 1300000],
  ['Zita Hanrot', 1989, 'Female', 'France', ['drama', 'comedy'], 48, 900000],
];

const additionalDirectors = [
  ['Nia DaCosta', 1989, 'Female', 'United States', ['drama', 'horror'], 80, 4500000],
  ['Shaka King', 1980, 'Male', 'United States', ['crime', 'drama'], 78, 3500000],
  ['Andrea Arnold', 1961, 'Female', 'United Kingdom', ['drama'], 84, 5000000],
  ['Robert Eggers', 1983, 'Male', 'United States', ['horror', 'historical'], 82, 5000000],
  ['Ari Aster', 1986, 'Male', 'United States', ['horror', 'thriller'], 80, 4500000],
  ['Marielle Heller', 1979, 'Female', 'United States', ['drama', 'comedy'], 78, 3500000],
  ['Ramin Bahrani', 1975, 'Male', 'United States', ['drama', 'crime'], 76, 3000000],
  ['Ruben Östlund', 1974, 'Male', 'Sweden', ['drama', 'comedy'], 84, 5000000],
  ['Yorgos Lanthimos', 1973, 'Male', 'Greece', ['drama', 'comedy'], 88, 6000000],
  ['Benh Zeitlin', 1982, 'Male', 'United States', ['drama', 'fantasy'], 75, 2800000],
];

const patches = [];

for (const [name, region, budget, reputation, specialties, strategy, riskTolerance] of studios) {
  patch(patches, `studio-${slug(name)}`, 'studioProfile', 'insert', undefined, {
    name,
    personality: `A ${region}-based studio profile representing a major or specialist film organization.`,
    budget,
    reputation,
    specialties,
    businessTendency: 'Real-world film studio profile',
    riskTolerance,
    releaseFrequency: strategy === 'boutique' || strategy === 'prestige' ? 5 : 8,
    brandIdentity: `${name} film slate`,
    biography: `Public film-industry studio entry for ${name}. Game economics and performance values are original simulation estimates.`,
  });
}

for (const [id, name, dealKind, , preferredGenres] of providers) {
  patch(patches, `provider-${id}`, 'providerDeal', 'insert', undefined, {
    id,
    dealKind,
    name,
    color: dealKind === 'streaming' ? 'bg-red-600' : 'bg-zinc-700',
    marketShare: dealKind === 'streaming' ? 10 : 7,
    averageRate: dealKind === 'streaming' ? 2500000 : 1500000,
    bonusMultiplier: dealKind === 'streaming' ? 1.2 : 1.05,
    requirements: { minQuality: 50, preferredGenres },
    expectations: {
      viewersPerShare: 900000,
      completionRate: dealKind === 'streaming' ? 65 : 55,
      subscriberGrowthRate: dealKind === 'streaming' ? 0.05 : 0.02,
    },
  });
}

for (const [id, name, type, credibility, bias, reach, specialties, established] of mediaSources) {
  patch(patches, `media-source-${id}`, 'mediaSource', 'insert', undefined, {
    id,
    name,
    type,
    credibility,
    bias,
    reach,
    specialties,
    established,
  });
}

for (const [title, owner, originDate, genre, originMedium] of franchises) {
  const id = `rw-${slug(title)}`;
  patch(patches, `franchise-${slug(title)}`, 'franchise', 'insert', undefined, {
    id,
    title,
    originDate,
    creatorStudioId: slug(owner),
    genre: [genreForFranchise(genre)],
    tone: ['horror', 'thriller', 'crime'].includes(genre) ? 'dark' : ['comedy', 'animation'].includes(genre) ? 'comedic' : 'pulpy',
    parodySource: title,
    originMedium,
    entries: [],
    status: 'active',
    franchiseTags: [genre, 'real-world property'],
    culturalWeight: 88,
    description: `${title} is a real-world franchise that originated as a ${originMedium} property.`,
    cost: 50000000,
  });

  const characterEntries = franchiseCharacters[title];
  if (!characterEntries) throw new Error(`Missing franchise character roster: ${title}`);

  const roleSet = characterEntries.map(([name, importance]) => {
    const id = `character-${slug(name)}`;
    return { id, name, importance, requiredType: 'actor' };
  });
  roleSet.push({ id: 'director', name: 'Director', importance: 'crew', requiredType: 'director', is_mandatory: true });

  const characterDb = characterEntries.map(([name, importance], index) => {
    const characterId = `character-${slug(name)}`;
    return {
      character_id: characterId,
      name,
      role_template_id: characterId,
      is_mandatory: index === 0,
      importance,
      requiredType: 'actor',
    };
  });
  characterDb.push({
    character_id: 'director',
    name: 'Director',
    role_template_id: 'director',
    is_mandatory: true,
    importance: 'crew',
    requiredType: 'director',
  });

  patch(patches, `roles-${slug(title)}`, 'franchiseRoleSet', 'insert', title, roleSet);
  patch(patches, `characters-${slug(title)}`, 'franchiseCharacterDb', 'insert', title, characterDb);
  patch(patches, `names-${slug(title)}`, 'parodyCharacterNames', 'insert', title, {
    byCharacterId: Object.fromEntries(characterDb.map((character) => [character.character_id, character.name])),
    byTemplateId: Object.fromEntries(characterDb.map((character) => [character.role_template_id, character.name])),
  });
}

for (const [id, name, medium, nominationWeek, ceremonyWeek, cutoffWeek, prestige] of awardShows) {
  patch(patches, `award-${id}`, 'awardShow', 'insert', undefined, {
    id,
    name,
    medium,
    nominationWeek,
    ceremonyWeek,
    cooldownWeeks: 1,
    eligibilityCutoffWeek: cutoffWeek,
    prestige,
    momentumBonus: Math.round(prestige * 0.8),
    categories: [
      { id: 'best-picture', name: 'Best Picture', awardKind: 'studio' },
      { id: 'best-director', name: 'Best Director', awardKind: 'talent', talent: { type: 'director' } },
      { id: 'best-actor', name: 'Best Actor', awardKind: 'talent', talent: { type: 'actor', gender: 'Male' } },
      { id: 'best-actress', name: 'Best Actress', awardKind: 'talent', talent: { type: 'actor', gender: 'Female' } },
      { id: 'best-supporting-actor', name: 'Best Supporting Actor', awardKind: 'talent', talent: { type: 'actor', gender: 'Male', supporting: true } },
      { id: 'best-supporting-actress', name: 'Best Supporting Actress', awardKind: 'talent', talent: { type: 'actor', gender: 'Female', supporting: true } },
      { id: 'best-screenplay', name: 'Best Screenplay', awardKind: 'studio' },
      { id: 'best-cinematography', name: 'Best Cinematography', awardKind: 'studio' },
    ],
  });
}

const talent = [
  ...talentActors.map((entry) => [...entry, 'actor', undefined, undefined, undefined, undefined, undefined]),
  ...talentDirectors.map((entry) => [...entry, 'director', undefined, undefined, undefined, undefined, undefined]),
  ...indieActors.map(([name, birthYear, gender, nationality, genres, reputation]) => [
    name, birthYear, gender, '', nationality, genres, 'actor', reputation, undefined, undefined, undefined, undefined,
  ]),
  ...indieDirectors.map(([name, birthYear, gender, nationality, genres, reputation]) => [
    name, birthYear, gender, '', nationality, genres, 'director', reputation, undefined, undefined, undefined, undefined,
  ]),
  ...lesserKnownActors.map(([name, birthYear, gender, nationality, genres, reputation, marketValue, sourceUrl]) => [
    name, birthYear, gender, '', nationality, genres, 'actor', reputation, marketValue, true, undefined, sourceUrl,
  ]),
  ...lesserKnownDirectors.map(([name, birthYear, gender, nationality, genres, reputation, marketValue, sourceUrl]) => [
    name, birthYear, gender, '', nationality, genres, 'director', reputation, marketValue, true, undefined, sourceUrl,
  ]),
  ...additionalActors.map(([name, birthYear, gender, nationality, genres, reputation, marketValue]) => [
    name, birthYear, gender, '', nationality, genres, 'actor', reputation, marketValue, true, undefined, wikipediaSourceUrl(name),
  ]),
  ...additionalDirectors.map(([name, birthYear, gender, nationality, genres, reputation, marketValue]) => [
    name, birthYear, gender, '', nationality, genres, 'director', reputation, marketValue, true, undefined, wikipediaSourceUrl(name),
  ]),
];

const marqueeTalent = new Set([
  'Marlon Brando', 'Robert De Niro', 'Al Pacino', 'Meryl Streep', 'Daniel Day-Lewis',
  'Denzel Washington', 'Tom Hanks', 'Anthony Hopkins', 'Cate Blanchett', 'Leonardo DiCaprio',
  'Frances McDormand', 'Michelle Yeoh', 'Martin Scorsese', 'Steven Spielberg',
  'Akira Kurosawa', 'Stanley Kubrick', 'Hayao Miyazaki', 'Bong Joon-ho',
  'Christopher Nolan', 'Alfred Hitchcock', 'Ingmar Bergman', 'Satyajit Ray',
]);
const acclaimedTalent = new Set([
  'Humphrey Bogart', 'James Stewart', 'Katharine Hepburn', 'Audrey Hepburn',
  'Sidney Poitier', 'Jack Nicholson', 'Dustin Hoffman', 'Morgan Freeman',
  'Helen Mirren', 'Juliette Binoche', 'Penelope Cruz', 'Nicole Kidman', 'Judi Dench',
  'Emma Thompson', 'Viola Davis', 'Mahershala Ali', 'Daniel Kaluuya', 'Brad Pitt',
  'Christian Bale', 'Toni Collette', 'Amy Adams', 'Sandra Huller', 'Tilda Swinton',
  'Hirokazu Kore-eda', 'Park Chan-wook', 'Jane Campion', 'Kathryn Bigelow',
  'Greta Gerwig', 'Chloe Zhao', 'Celine Sciamma', 'Lucrecia Martel',
  'Asghar Farhadi', 'Denis Villeneuve', 'David Fincher', 'Ridley Scott',
  'James Cameron', 'Peter Jackson', 'George Miller', 'Guillermo del Toro',
  'Alfonso Cuaron', 'Spike Lee', 'Jordan Peele', 'Barry Jenkins', 'Ryan Coogler',
  'Ava DuVernay', 'Steve McQueen', 'Ang Lee', 'Zhang Yimou', 'Wong Kar-wai',
  'Quentin Tarantino',
]);
const deceasedTalent = new Set([
  'Marlon Brando', 'Humphrey Bogart', 'James Stewart', 'Katharine Hepburn',
  'Audrey Hepburn', 'Sidney Poitier', 'Alfred Hitchcock',
  'Stanley Kubrick', 'Akira Kurosawa', 'Ingmar Bergman', 'Federico Fellini',
  'Satyajit Ray', 'Jean-Luc Godard', 'Yasujiro Ozu', 'Carrie Fisher',
]);

const skill = (value) => Math.max(35, Math.min(99, Math.round(value)));
const genreHas = (genres, ...wanted) => wanted.some((genre) => genres.includes(genre));

function buildTalentSkills(type, genres, reputation) {
  if (type === 'actor') {
    const dramatic = genreHas(genres, 'drama', 'crime', 'biography', 'historical');
    const comic = genreHas(genres, 'comedy', 'romance');
    const physical = genreHas(genres, 'action', 'adventure', 'sports');
    const fantastic = genreHas(genres, 'sci-fi', 'fantasy', 'horror');
    return {
      dramaticRange: skill(reputation + (dramatic ? 3 : -2)),
      emotionalDepth: skill(reputation + (dramatic ? 2 : 0)),
      subtlety: skill(reputation + (dramatic ? 1 : -2)),
      comedicTiming: skill(reputation + (comic ? 4 : -5)),
      physicality: skill(reputation + (physical ? 4 : -3)),
      improvisation: skill(reputation - 1),
      voiceAndDiction: skill(reputation),
      chemistry: skill(reputation),
      screenPresence: skill(reputation + 3),
      consistency: skill(reputation - 1),
      professionalism: skill(reputation),
      genreVersatility: skill(reputation + (genres.length > 2 ? 2 : -2) + (fantastic ? 1 : 0)),
    };
  }

  const visual = genreHas(genres, 'sci-fi', 'fantasy', 'action', 'adventure', 'animation');
  const character = genreHas(genres, 'drama', 'crime', 'romance', 'biography');
  return {
    visualStorytelling: skill(reputation + (visual ? 4 : 0)),
    performanceDirection: skill(reputation + (character ? 3 : 0)),
    blocking: skill(reputation),
    pacing: skill(reputation + (genreHas(genres, 'thriller', 'action', 'comedy') ? 2 : 0)),
    toneControl: skill(reputation + 1),
    shotDesign: skill(reputation + (visual ? 3 : 0)),
    editingRhythm: skill(reputation),
    productionManagement: skill(reputation - 1),
    budgetDiscipline: skill(reputation - 2),
    collaboration: skill(reputation),
    genreFluency: skill(reputation + (genres.length > 2 ? 2 : 0)),
    consistency: skill(reputation - 1),
  };
}

for (const [
  name,
  birthYear,
  gender,
  ,
  nationality,
  genres,
  type,
  reputationOverride,
  marketValueOverride,
  isNotableOverride,
  biographyOverride,
  sourceUrlOverride,
] of talent) {
  const experience = Math.min(60, Math.max(1, databaseYear - birthYear - 18));
  const reputation = reputationOverride ?? (marqueeTalent.has(name) ? 96 : acclaimedTalent.has(name) ? 88 : 78);
  const marketValueBase = type === 'director' ? 600000 : 300000;
  const marketValue = marketValueOverride ?? Math.min(
      type === 'director' ? 10000000 : 6000000,
      Math.round((marketValueBase + experience * 140000 + Math.max(0, reputation - 20) * 9000)
        * Math.max(0.6, 1 - Math.abs(databaseYear - birthYear - (type === 'director' ? 45 : 35)) * 0.008))
    );
  const deceased = deceasedTalent.has(name);
  patch(patches, `talent-${slug(name)}`, 'talent', 'insert', undefined, {
    id: `${isNotableOverride === false ? 'emerging' : 'real'}-${slug(name)}`,
    name,
    type,
    age: databaseYear - birthYear,
    gender,
    nationality,
    experience,
    reputation,
    marketValue,
    specialties: genres,
    genres,
    ...(type === 'actor'
      ? { actingSkills: buildTalentSkills(type, genres, reputation) }
      : { directingSkills: buildTalentSkills(type, genres, reputation) }),
    sourceUrl: sourceUrlOverride ?? wikipediaSourceUrl(name),
    contractStatus: deceased ? 'retired' : 'available',
    careerStage: deceased || experience >= 45 ? 'legend' : experience >= 30 ? 'veteran' : experience >= 15 ? 'established' : 'rising',
    isNotable: isNotableOverride ?? true,
    biography: biographyOverride ?? `Public real-world ${type} entry. The talent biography intentionally contains no copied biographical prose.`,
  });
}

const bundle = {
  version: 1,
  mods: [{
    id: modId,
    name: 'Real-World Film Industry',
    version: '1.1.0',
    author: 'Studio Magnate',
    description: 'A complimentary built-in real-world mod covering major studios, franchises, award shows, providers, actors, and directors, including lesser-known credited performers and filmmakers. Talent ages are birth-year approximations at the 2024 game baseline. Talent experience, career stage, reputation, skills, market values, studio economics, provider deals, award prestige, and translated award weeks are subjective simulation ratings, not measured industry statistics.',
    enabled: true,
    apiVersion: 1,
  }],
  patches,
};

async function main() {
  const output = resolve(process.cwd(), 'examples', 'real-world-film-industry.mod.json');
  await mkdir(dirname(output), { recursive: true });
  await writeFile(output, `${JSON.stringify(bundle, null, 2)}\n`, 'utf8');

  const counts = patches.reduce((result, entry) => {
    result[entry.entityType] = (result[entry.entityType] ?? 0) + 1;
    return result;
  }, {});

  console.log(JSON.stringify({
    output,
    patchCount: patches.length,
    counts,
  }, null, 2));
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
