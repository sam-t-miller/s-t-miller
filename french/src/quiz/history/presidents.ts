// One entry per continuous period in office. The next accession ends the previous
// presidency, even when the successor took the oath later. Sources in docs/quiz.md.
export interface Presidency {
  name: string;
  start: string;
  events: string[];
  laterTermStarts?: readonly string[]; // Start dates of consecutive terms within this presidency.
  aliases?: string[];
  tenure?: 'First presidency' | 'Second presidency';
}

export const presidencies: Presidency[] = [
  {
    name: 'George Washington', start: '30 Apr 1789', laterTermStarts: ['4 Mar 1793'],
    events: [
      'Signed the charter for the first Bank of the United States.',
      'Declared neutrality in the war between France and Britain.',
      'Called out the militia to put down the Whiskey Rebellion.',
    ],
  },
  {
    name: 'John Adams', start: '4 Mar 1797',
    events: [
      'Signed the Alien and Sedition Acts.',
      'Sent diplomats to end the undeclared naval war with France.',
      'Appointed John Marshall as chief justice.',
    ],
  },
  {
    name: 'Thomas Jefferson', start: '4 Mar 1801', laterTermStarts: ['4 Mar 1805'],
    events: [
      'Bought the Louisiana Territory from France.',
      'Commissioned the Lewis and Clark expedition.',
      'Signed an embargo on exports to foreign ports.',
    ],
  },
  {
    name: 'James Madison', start: '4 Mar 1809', laterTermStarts: ['4 Mar 1813'],
    events: [
      'Asked Congress to declare war on Britain.',
      'Ratified the Treaty of Ghent.',
      'Signed the charter for the Second Bank of the United States.',
    ],
  },
  {
    name: 'James Monroe', start: '4 Mar 1817', laterTermStarts: ['4 Mar 1821'],
    events: [
      'Signed the Missouri Compromise.',
      'Acquired Florida from Spain under the Adams–Onís Treaty.',
      'Warned European powers against further colonisation in the Americas.',
    ],
  },
  {
    name: 'John Quincy Adams', start: '4 Mar 1825', aliases: ['John Q Adams'],
    events: [
      'Proposed a national university and an astronomical observatory.',
      'Broke ground for the Chesapeake and Ohio Canal.',
      'Signed the tariff opponents called the Tariff of Abominations.',
    ],
  },
  {
    name: 'Andrew Jackson', start: '4 Mar 1829', laterTermStarts: ['4 Mar 1833'],
    events: [
      'Signed the Indian Removal Act.',
      'Vetoed a new charter for the Second Bank of the United States.',
      'Challenged South Carolina’s attempt to nullify federal tariffs.',
    ],
  },
  {
    name: 'Martin Van Buren', start: '4 Mar 1837',
    events: [
      'Established the Independent Treasury system.',
      'Sent troops to force Cherokee people west on the Trail of Tears.',
      'Kept the United States neutral during rebellions in Canada.',
    ],
  },
  {
    name: 'William Henry Harrison', start: '4 Mar 1841', aliases: ['William Harrison', 'William H Harrison'],
    events: [
      'Delivered the longest presidential inaugural address.',
      'Appointed Daniel Webster as secretary of state.',
      'Called a special session of Congress to address the financial crisis.',
    ],
  },
  {
    name: 'John Tyler', start: '4 Apr 1841',
    events: [
      'Claimed full presidential powers after his predecessor died.',
      'Twice vetoed plans for a new national bank.',
      'Signed the joint resolution to annex Texas.',
    ],
  },
  {
    name: 'James K. Polk', start: '4 Mar 1845', aliases: ['James Knox Polk'],
    events: [
      'Settled the Oregon boundary dispute with Britain.',
      'Led the country through the Mexican–American War.',
      'Signed the Walker Tariff to lower import duties.',
    ],
  },
  {
    name: 'Zachary Taylor', start: '4 Mar 1849',
    events: [
      'Urged Congress to admit California as a free state.',
      'Opposed Texas’s claim to part of New Mexico.',
      'Negotiated the Clayton–Bulwer Treaty on a Central American canal.',
    ],
  },
  {
    name: 'Millard Fillmore', start: '9 Jul 1850',
    events: [
      'Signed a compromise admitting California as a free state.',
      'Enforced the new Fugitive Slave Act.',
      'Sent Commodore Perry to open trade with Japan.',
    ],
  },
  {
    name: 'Franklin Pierce', start: '4 Mar 1853',
    events: [
      'Signed the Kansas–Nebraska Act.',
      'Acquired land from Mexico in the Gadsden Purchase.',
      'Recognised the pro-slavery territorial government in Kansas.',
    ],
  },
  {
    name: 'James Buchanan', start: '4 Mar 1857',
    events: [
      'Backed the pro-slavery Lecompton Constitution for Kansas.',
      'Sent federal troops to Utah during a dispute with Mormon leaders.',
      'Denied that the federal government could force seceding states to stay.',
    ],
  },
  {
    name: 'Abraham Lincoln', start: '4 Mar 1861', laterTermStarts: ['4 Mar 1865'],
    events: [
      'Led the Union during the Civil War.',
      'Issued the Emancipation Proclamation.',
      'Signed the Homestead Act.',
    ],
  },
  {
    name: 'Andrew Johnson', start: '15 Apr 1865',
    events: [
      'Pardoned thousands of former Confederates.',
      'Vetoed a civil rights bill that Congress then passed over his objection.',
      'Dismissed Edwin Stanton as secretary of war, triggering impeachment.',
    ],
  },
  {
    name: 'Ulysses S. Grant', start: '4 Mar 1869', laterTermStarts: ['4 Mar 1873'],
    events: [
      'Used federal power to prosecute the Ku Klux Klan.',
      'Signed the law establishing the Department of Justice.',
      'Made Yellowstone the first national park.',
    ],
  },
  {
    name: 'Rutherford B. Hayes', start: '4 Mar 1877', aliases: ['Rutherford Birchard Hayes'],
    events: [
      'Withdrew troops from statehouses in Louisiana and South Carolina.',
      'Sent federal troops to break the Great Railroad Strike.',
      'Vetoed the Bland–Allison silver bill.',
    ],
  },
  {
    name: 'James A. Garfield', start: '4 Mar 1881', aliases: ['James Abram Garfield'],
    events: [
      'Appointed James G. Blaine as secretary of state.',
      'Challenged Senate patronage by naming William Robertson to run New York customs.',
      'Backed an investigation into fraud on postal routes.',
    ],
  },
  {
    name: 'Chester A. Arthur', start: '19 Sep 1881', aliases: ['Chester Alan Arthur'],
    events: [
      'Signed the Pendleton Act to reform civil service hiring.',
      'Signed the Chinese Exclusion Act.',
      'Approved construction of new steel warships for the Navy.',
    ],
  },
  {
    name: 'Grover Cleveland', start: '4 Mar 1885', tenure: 'First presidency',
    events: [
      'Signed the Interstate Commerce Act to regulate railroads.',
      'Vetoed federal seed aid for drought-stricken Texas farmers.',
      'Signed the Dawes Act dividing tribal lands into individual allotments.',
    ],
  },
  {
    name: 'Benjamin Harrison', start: '4 Mar 1889',
    events: [
      'Signed the Sherman Antitrust Act.',
      'Approved the McKinley Tariff.',
      'Admitted six new states, including both Dakotas.',
    ],
  },
  {
    name: 'Grover Cleveland', start: '4 Mar 1893', tenure: 'Second presidency',
    events: [
      'Secured repeal of the Sherman Silver Purchase Act’s buying requirement.',
      'Sent federal troops to Chicago during the Pullman Strike.',
      'Withdrew a treaty to annex Hawaii from Senate consideration.',
    ],
  },
  {
    name: 'William McKinley', start: '4 Mar 1897', laterTermStarts: ['4 Mar 1901'],
    events: [
      'Led the country through the Spanish–American War.',
      'Signed the resolution annexing Hawaii.',
      'Signed the Gold Standard Act.',
    ],
  },
  {
    name: 'Theodore Roosevelt', start: '14 Sep 1901', laterTermStarts: ['4 Mar 1905'], aliases: ['Teddy Roosevelt'],
    events: [
      'Intervened to settle a major coal strike.',
      'Secured the right to build the Panama Canal.',
      'Signed the Pure Food and Drug Act.',
    ],
  },
  {
    name: 'William Howard Taft', start: '4 Mar 1909', aliases: ['William Taft', 'William H Taft'],
    events: [
      'Signed the Payne–Aldrich Tariff.',
      'Promoted American investment abroad through Dollar Diplomacy.',
      'Established the Children’s Bureau to study child welfare.',
    ],
  },
  {
    name: 'Woodrow Wilson', start: '4 Mar 1913', laterTermStarts: ['4 Mar 1917'],
    events: [
      'Signed the Federal Reserve Act.',
      'Asked Congress to enter the First World War.',
      'Proposed the League of Nations as part of his Fourteen Points.',
    ],
  },
  {
    name: 'Warren G. Harding', start: '4 Mar 1921', aliases: ['Warren Gamaliel Harding'],
    events: [
      'Convened the Washington Naval Conference.',
      'Signed emergency quotas restricting immigration.',
      'Created the Bureau of the Budget.',
    ],
  },
  {
    name: 'Calvin Coolidge', start: '2 Aug 1923', laterTermStarts: ['4 Mar 1925'],
    events: [
      'Signed the Indian Citizenship Act.',
      'Cut federal income tax rates.',
      'Vetoed the McNary–Haugen farm relief bill twice.',
    ],
  },
  {
    name: 'Herbert Hoover', start: '4 Mar 1929',
    events: [
      'Signed the Smoot–Hawley Tariff.',
      'Created the Reconstruction Finance Corporation during the Depression.',
      'Ordered the Army to clear Bonus Army protesters from central Washington.',
    ],
  },
  {
    name: 'Franklin D. Roosevelt', start: '4 Mar 1933', laterTermStarts: ['20 Jan 1937', '20 Jan 1941', '20 Jan 1945'], aliases: ['Franklin Delano Roosevelt', 'FDR'],
    events: [
      'Launched the New Deal.',
      'Signed the Social Security Act.',
      'Asked Congress to declare war on Japan after Pearl Harbor.',
    ],
  },
  {
    name: 'Harry S. Truman', start: '12 Apr 1945', laterTermStarts: ['20 Jan 1949'],
    events: [
      'Authorised the use of atomic bombs against Japan.',
      'Signed the Marshall Plan to aid European recovery.',
      'Ordered the desegregation of the armed forces.',
    ],
  },
  {
    name: 'Dwight D. Eisenhower', start: '20 Jan 1953', laterTermStarts: ['20 Jan 1957'], aliases: ['Dwight David Eisenhower'],
    events: [
      'Signed legislation funding the interstate highway system.',
      'Sent troops to enforce school integration in Little Rock.',
      'Signed the law creating NASA.',
    ],
  },
  {
    name: 'John F. Kennedy', start: '20 Jan 1961', aliases: ['John Fitzgerald Kennedy', 'JFK'],
    events: [
      'Established the Peace Corps.',
      'Approved the Bay of Pigs invasion.',
      'Ordered a naval quarantine during the Cuban Missile Crisis.',
    ],
  },
  {
    name: 'Lyndon B. Johnson', start: '22 Nov 1963', laterTermStarts: ['20 Jan 1965'], aliases: ['Lyndon Baines Johnson', 'LBJ'],
    events: [
      'Signed the Civil Rights Act banning segregation in public accommodations.',
      'Launched Medicare and Medicaid.',
      'Escalated American military involvement in Vietnam.',
    ],
  },
  {
    name: 'Richard Nixon', start: '20 Jan 1969', laterTermStarts: ['20 Jan 1973'], aliases: ['Richard M Nixon', 'Richard Milhous Nixon'],
    events: [
      'Created the Environmental Protection Agency.',
      'Visited China to reopen diplomatic ties.',
      'Resigned amid the Watergate scandal.',
    ],
  },
  {
    name: 'Gerald Ford', start: '9 Aug 1974', aliases: ['Gerald R Ford', 'Gerald Rudolph Ford'],
    events: [
      'Pardoned Richard Nixon.',
      'Oversaw the evacuation of Americans from Saigon.',
      'Signed the Helsinki Accords.',
    ],
  },
  {
    name: 'Jimmy Carter', start: '20 Jan 1977', aliases: ['James Carter', 'James Earl Carter'],
    events: [
      'Brokered the Camp David Accords.',
      'Signed treaties to transfer control of the Panama Canal to Panama.',
      'Approved a failed rescue mission during the Iran hostage crisis.',
    ],
  },
  {
    name: 'Ronald Reagan', start: '20 Jan 1981', laterTermStarts: ['20 Jan 1985'], aliases: ['Ronald Wilson Reagan'],
    events: [
      'Signed major income tax cuts.',
      'Announced the Strategic Defense Initiative.',
      'Signed a treaty with the Soviet Union eliminating intermediate-range missiles.',
    ],
  },
  {
    name: 'George H. W. Bush', start: '20 Jan 1989',
    aliases: ['George HW Bush', 'George Herbert Walker Bush', 'HW Bush', 'H W Bush', 'HW', 'H W'],
    events: [
      'Led the coalition that drove Iraqi forces out of Kuwait.',
      'Signed the Americans with Disabilities Act.',
      'Negotiated the North American Free Trade Agreement.',
    ],
  },
  {
    name: 'Bill Clinton', start: '20 Jan 1993', laterTermStarts: ['20 Jan 1997'], aliases: ['William Clinton', 'William Jefferson Clinton'],
    events: [
      'Signed the law implementing the North American Free Trade Agreement.',
      'Overhauled federal welfare benefits.',
      'Approved NATO air strikes during the Kosovo conflict.',
    ],
  },
  {
    name: 'George W. Bush', start: '20 Jan 2001', laterTermStarts: ['20 Jan 2005'], aliases: ['George Walker Bush', 'W Bush', 'W'],
    events: [
      'Launched the war in Afghanistan after the September 11 attacks.',
      'Signed the No Child Left Behind Act.',
      'Ordered the invasion of Iraq.',
    ],
  },
  {
    name: 'Barack Obama', start: '20 Jan 2009', laterTermStarts: ['20 Jan 2013'], aliases: ['Barack Hussein Obama'],
    events: [
      'Signed the Affordable Care Act.',
      'Authorised the raid that killed Osama bin Laden.',
      'Restored diplomatic relations with Cuba.',
    ],
  },
  {
    name: 'Donald Trump', start: '20 Jan 2017', tenure: 'First presidency', aliases: ['Donald J Trump', 'Donald John Trump'],
    events: [
      'Signed the Tax Cuts and Jobs Act.',
      'Replaced NAFTA with the US–Mexico–Canada Agreement.',
      'Launched Operation Warp Speed to accelerate COVID vaccine development.',
    ],
  },
  {
    name: 'Joe Biden', start: '20 Jan 2021', aliases: ['Joseph Biden', 'Joseph R Biden', 'Joseph Robinette Biden'],
    events: [
      'Completed the withdrawal of US troops from Afghanistan.',
      'Signed the bipartisan infrastructure law.',
      'Funded domestic semiconductor manufacturing through the CHIPS and Science Act.',
    ],
  },
  {
    name: 'Donald Trump', start: '20 Jan 2025', tenure: 'Second presidency', aliases: ['Donald J Trump', 'Donald John Trump'],
    events: [
      'Declared a new national emergency at the southern border.',
      'Ordered a second US withdrawal from the Paris climate agreement.',
      'Announced sweeping reciprocal tariffs on imports.',
    ],
  },
];
