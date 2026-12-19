// One entry per continuous period in office. The next accession ends the previous
// presidency, even when the successor took the oath later. Sources in docs/quiz.md.
interface PresidentialTerm {
  start: string;
  clues: readonly [string, string, string];
}

export interface Presidency {
  name: string;
  terms: readonly [PresidentialTerm, ...PresidentialTerm[]];
  aliases?: string[];
  tenure?: 'First presidency' | 'Second presidency';
}

export const presidencies: Presidency[] = [
  {
    name: 'George Washington',
    terms: [
      {
        start: '30 Apr 1789',
        clues: [
          'Signed the charter for the first Bank of the United States.',
          'Signed the Judiciary Act establishing the federal court system.',
          'Signed the Residence Act locating the permanent capital on the Potomac.',
        ],
      },
      {
        start: '4 Mar 1793',
        clues: [
          'Declared neutrality in the war between France and Britain.',
          'Called out the militia to put down the Whiskey Rebellion.',
          'Ratified Jay’s Treaty with Britain.',
        ],
      },
    ],
  },
  {
    name: 'John Adams',
    terms: [
      {
        start: '4 Mar 1797',
        clues: [
          'Signed the Alien and Sedition Acts.',
          'Sent diplomats to end the undeclared naval war with France.',
          'Appointed John Marshall as chief justice.',
        ],
      },
    ],
  },
  {
    name: 'Thomas Jefferson',
    terms: [
      {
        start: '4 Mar 1801',
        clues: [
          'Bought the Louisiana Territory from France.',
          'Commissioned the Lewis and Clark expedition.',
          'Sent a naval squadron to the Mediterranean at the start of the First Barbary War.',
        ],
      },
      {
        start: '4 Mar 1805',
        clues: [
          'Signed an embargo on exports to foreign ports.',
          'Signed the law banning the importation of enslaved people into the United States.',
          'Warned Americans against taking part in Aaron Burr’s planned expedition into Spanish territory.',
        ],
      },
    ],
  },
  {
    name: 'James Madison',
    terms: [
      {
        start: '4 Mar 1809',
        clues: [
          'Asked Congress to declare war on Britain.',
          'Proclaimed the US occupation of part of Spanish West Florida.',
          'Admitted Louisiana as a state.',
        ],
      },
      {
        start: '4 Mar 1813',
        clues: [
          'Ratified the Treaty of Ghent, ending the war with Britain.',
          'Signed the charter for the Second Bank of the United States.',
          'Left Washington as British troops approached and burned the capital.',
        ],
      },
    ],
  },
  {
    name: 'James Monroe',
    terms: [
      {
        start: '4 Mar 1817',
        clues: [
          'Signed the Missouri Compromise.',
          'Negotiated the Adams–Onís Treaty with Spain to acquire Florida.',
          'Proclaimed the Rush–Bagot agreement limiting naval forces on the Great Lakes.',
        ],
      },
      {
        start: '4 Mar 1821',
        clues: [
          'Warned European powers against further colonisation in the Americas.',
          'Recognised newly independent Latin American republics.',
          'Invited the Marquis de Lafayette to tour the United States.',
        ],
      },
    ],
  },
  {
    name: 'John Quincy Adams', aliases: ['John Q Adams'],
    terms: [
      {
        start: '4 Mar 1825',
        clues: [
          'Proposed a national university and an astronomical observatory.',
          'Broke ground for the Chesapeake and Ohio Canal.',
          'Signed the tariff opponents called the Tariff of Abominations.',
        ],
      },
    ],
  },
  {
    name: 'Andrew Jackson',
    terms: [
      {
        start: '4 Mar 1829',
        clues: [
          'Signed the Indian Removal Act.',
          'Vetoed a new charter for the Second Bank of the United States.',
          'Issued a proclamation rejecting South Carolina’s claim that it could nullify federal tariffs.',
        ],
      },
      {
        start: '4 Mar 1833',
        clues: [
          'Moved federal deposits out of the Second Bank of the United States.',
          'Issued the Specie Circular requiring most buyers of federal land to pay in gold or silver.',
          'Paid off the national debt.',
        ],
      },
    ],
  },
  {
    name: 'Martin Van Buren',
    terms: [
      {
        start: '4 Mar 1837',
        clues: [
          'Established the Independent Treasury system.',
          'Sent troops to force Cherokee people west on the Trail of Tears.',
          'Kept the United States neutral during rebellions in Canada.',
        ],
      },
    ],
  },
  {
    name: 'William Henry Harrison', aliases: ['William Harrison', 'William H Harrison'],
    terms: [
      {
        start: '4 Mar 1841',
        clues: [
          'Delivered the longest presidential inaugural address.',
          'Appointed Daniel Webster as secretary of state.',
          'Called a special session of Congress to address the financial crisis.',
        ],
      },
    ],
  },
  {
    name: 'John Tyler',
    terms: [
      {
        start: '4 Apr 1841',
        clues: [
          'Claimed full presidential powers after his predecessor died.',
          'Twice vetoed plans for a new national bank.',
          'Signed the joint resolution to annex Texas.',
        ],
      },
    ],
  },
  {
    name: 'James K. Polk', aliases: ['James Knox Polk'],
    terms: [
      {
        start: '4 Mar 1845',
        clues: [
          'Settled the Oregon boundary dispute with Britain.',
          'Led the country through the Mexican–American War.',
          'Signed the Walker Tariff to lower import duties.',
        ],
      },
    ],
  },
  {
    name: 'Zachary Taylor',
    terms: [
      {
        start: '4 Mar 1849',
        clues: [
          'Urged Congress to admit California as a free state.',
          'Opposed Texas’s claim to part of New Mexico.',
          'Negotiated the Clayton–Bulwer Treaty on a Central American canal.',
        ],
      },
    ],
  },
  {
    name: 'Millard Fillmore',
    terms: [
      {
        start: '9 Jul 1850',
        clues: [
          'Signed a compromise admitting California as a free state.',
          'Enforced the new Fugitive Slave Act.',
          'Sent Commodore Perry to open trade with Japan.',
        ],
      },
    ],
  },
  {
    name: 'Franklin Pierce',
    terms: [
      {
        start: '4 Mar 1853',
        clues: [
          'Signed the Kansas–Nebraska Act.',
          'Acquired land from Mexico in the Gadsden Purchase.',
          'Recognised the pro-slavery territorial government in Kansas.',
        ],
      },
    ],
  },
  {
    name: 'James Buchanan',
    terms: [
      {
        start: '4 Mar 1857',
        clues: [
          'Backed the pro-slavery Lecompton Constitution for Kansas.',
          'Sent federal troops to Utah during a dispute with Mormon leaders.',
          'Denied that the federal government could force seceding states to stay.',
        ],
      },
    ],
  },
  {
    name: 'Abraham Lincoln',
    terms: [
      {
        start: '4 Mar 1861',
        clues: [
          'Issued the Emancipation Proclamation.',
          'Signed the Homestead Act.',
          'Delivered the Gettysburg Address.',
        ],
      },
      {
        start: '4 Mar 1865',
        clues: [
          'Urged reconciliation with the South in his second inaugural address.',
          'Visited Richmond just after Union forces took the Confederate capital.',
          'Publicly backed voting rights for some Black men in his final speech.',
        ],
      },
    ],
  },
  {
    name: 'Andrew Johnson',
    terms: [
      {
        start: '15 Apr 1865',
        clues: [
          'Pardoned thousands of former Confederates.',
          'Vetoed a civil rights bill that Congress then passed over his objection.',
          'Dismissed Edwin Stanton as secretary of war, triggering impeachment.',
        ],
      },
    ],
  },
  {
    name: 'Ulysses S. Grant',
    terms: [
      {
        start: '4 Mar 1869',
        clues: [
          'Used federal power to prosecute the Ku Klux Klan.',
          'Signed the law establishing the Department of Justice.',
          'Made Yellowstone the first national park.',
        ],
      },
      {
        start: '4 Mar 1873',
        clues: [
          'Signed the Civil Rights Act barring racial discrimination in public accommodations and jury selection.',
          'Signed the Specie Resumption Act to make paper currency redeemable in gold.',
          'His Treasury Department uncovered the Whiskey Ring’s tax fraud.',
        ],
      },
    ],
  },
  {
    name: 'Rutherford B. Hayes', aliases: ['Rutherford Birchard Hayes'],
    terms: [
      {
        start: '4 Mar 1877',
        clues: [
          'Withdrew troops from statehouses in Louisiana and South Carolina.',
          'Sent federal troops to break the Great Railroad Strike.',
          'Vetoed the Bland–Allison silver bill.',
        ],
      },
    ],
  },
  {
    name: 'James A. Garfield', aliases: ['James Abram Garfield'],
    terms: [
      {
        start: '4 Mar 1881',
        clues: [
          'Appointed James G. Blaine as secretary of state.',
          'Challenged Senate patronage by naming William Robertson to run New York customs.',
          'Backed an investigation into fraud on postal routes.',
        ],
      },
    ],
  },
  {
    name: 'Chester A. Arthur', aliases: ['Chester Alan Arthur'],
    terms: [
      {
        start: '19 Sep 1881',
        clues: [
          'Signed the Pendleton Act to reform civil service hiring.',
          'Signed the Chinese Exclusion Act.',
          'Approved construction of new steel warships for the Navy.',
        ],
      },
    ],
  },
  {
    name: 'Grover Cleveland', tenure: 'First presidency',
    terms: [
      {
        start: '4 Mar 1885',
        clues: [
          'Signed the Interstate Commerce Act to regulate railroads.',
          'Vetoed federal seed aid for drought-stricken Texas farmers.',
          'Signed the Dawes Act dividing tribal lands into individual allotments.',
        ],
      },
    ],
  },
  {
    name: 'Benjamin Harrison',
    terms: [
      {
        start: '4 Mar 1889',
        clues: [
          'Signed the Sherman Antitrust Act.',
          'Approved the McKinley Tariff.',
          'Admitted six new states, including both Dakotas.',
        ],
      },
    ],
  },
  {
    name: 'Grover Cleveland', tenure: 'Second presidency',
    terms: [
      {
        start: '4 Mar 1893',
        clues: [
          'Secured repeal of the Sherman Silver Purchase Act’s buying requirement.',
          'Sent federal troops to Chicago during the Pullman Strike.',
          'Withdrew a treaty to annex Hawaii from Senate consideration.',
        ],
      },
    ],
  },
  {
    name: 'William McKinley',
    terms: [
      {
        start: '4 Mar 1897',
        clues: [
          'Led the country through the Spanish–American War.',
          'Signed the resolution annexing Hawaii.',
          'Signed the Gold Standard Act.',
        ],
      },
      {
        start: '4 Mar 1901',
        clues: [
          'Appointed William Howard Taft civil governor of the Philippines.',
          'Announced that he would decline to run for a third term.',
          'Called for reciprocal trade agreements in a speech at the Pan-American Exposition in Buffalo.',
        ],
      },
    ],
  },
  {
    name: 'Theodore Roosevelt', aliases: ['Teddy Roosevelt'],
    terms: [
      {
        start: '14 Sep 1901',
        clues: [
          'Intervened to settle a major coal strike.',
          'Secured the right to build the Panama Canal.',
          'Signed the law creating the Department of Commerce and Labor.',
        ],
      },
      {
        start: '4 Mar 1905',
        clues: [
          'Signed the Pure Food and Drug Act.',
          'Mediated the peace talks that ended the Russo–Japanese War.',
          'Sent the Great White Fleet on a voyage around the world.',
        ],
      },
    ],
  },
  {
    name: 'William Howard Taft', aliases: ['William Taft', 'William H Taft'],
    terms: [
      {
        start: '4 Mar 1909',
        clues: [
          'Signed the Payne–Aldrich Tariff.',
          'Promoted American investment abroad through Dollar Diplomacy.',
          'Established the Children’s Bureau to study child welfare.',
        ],
      },
    ],
  },
  {
    name: 'Woodrow Wilson',
    terms: [
      {
        start: '4 Mar 1913',
        clues: [
          'Signed the Federal Reserve Act.',
          'Signed the Clayton Antitrust Act.',
          'Signed the Keating–Owen Act restricting interstate trade in goods made with child labour.',
        ],
      },
      {
        start: '4 Mar 1917',
        clues: [
          'Asked Congress to enter the First World War.',
          'Proposed the League of Nations as part of his Fourteen Points.',
          'Signed the Treaty of Versailles, which the Senate refused to ratify.',
        ],
      },
    ],
  },
  {
    name: 'Warren G. Harding', aliases: ['Warren Gamaliel Harding'],
    terms: [
      {
        start: '4 Mar 1921',
        clues: [
          'Convened the Washington Naval Conference.',
          'Signed emergency quotas restricting immigration.',
          'Created the Bureau of the Budget.',
        ],
      },
    ],
  },
  {
    name: 'Calvin Coolidge',
    terms: [
      {
        start: '2 Aug 1923',
        clues: [
          'Signed the Indian Citizenship Act.',
          'Signed a law lowering federal income tax rates and creating the Board of Tax Appeals.',
          'Signed immigration quotas that sharply restricted entry from Southern and Eastern Europe.',
        ],
      },
      {
        start: '4 Mar 1925',
        clues: [
          'Vetoed the McNary–Haugen farm relief bill twice.',
          'Signed the Radio Act creating a commission to regulate broadcasting.',
          'Ratified the Kellogg–Briand Pact, under which nations renounced war as an instrument of policy.',
        ],
      },
    ],
  },
  {
    name: 'Herbert Hoover',
    terms: [
      {
        start: '4 Mar 1929',
        clues: [
          'Signed the Smoot–Hawley Tariff.',
          'Created the Reconstruction Finance Corporation during the Depression.',
          'Ordered the Army to clear Bonus Army protesters from central Washington.',
        ],
      },
    ],
  },
  {
    name: 'Franklin D. Roosevelt', aliases: ['Franklin Delano Roosevelt', 'FDR'],
    terms: [
      {
        start: '4 Mar 1933',
        clues: [
          'Declared a nationwide bank holiday during the banking crisis.',
          'Signed the Social Security Act.',
          'Created the Works Progress Administration to provide jobs during the Depression.',
        ],
      },
      {
        start: '20 Jan 1937',
        clues: [
          'Proposed adding seats to the Supreme Court after it struck down New Deal measures.',
          'Signed the Fair Labor Standards Act establishing a federal minimum wage.',
          'Signed the first peacetime military draft in US history.',
        ],
      },
      {
        start: '20 Jan 1941',
        clues: [
          'Asked Congress to declare war on Japan after Pearl Harbor.',
          'Issued the executive order that led to the forced removal and incarceration of Japanese Americans.',
          'Signed the GI Bill to help returning veterans pay for education and housing.',
        ],
      },
      {
        start: '20 Jan 1945',
        clues: [
          'Met Churchill and Stalin at Yalta to discuss the end of the war and postwar Europe.',
          'Met Saudi Arabia’s King Abdulaziz aboard the USS Quincy.',
          'Chose the US delegation to the San Francisco conference that would draft the UN Charter.',
        ],
      },
    ],
  },
  {
    name: 'Harry S. Truman',
    terms: [
      {
        start: '12 Apr 1945',
        clues: [
          'Authorised the use of atomic bombs against Japan.',
          'Signed the Marshall Plan to aid European recovery.',
          'Ordered the desegregation of the armed forces.',
        ],
      },
      {
        start: '20 Jan 1949',
        clues: [
          'Sent US troops to defend South Korea after North Korea invaded.',
          'Proclaimed the North Atlantic Treaty in force, establishing NATO.',
          'Relieved General Douglas MacArthur of command during the Korean War.',
        ],
      },
    ],
  },
  {
    name: 'Dwight D. Eisenhower', aliases: ['Dwight David Eisenhower'],
    terms: [
      {
        start: '20 Jan 1953',
        clues: [
          'Signed legislation funding the interstate highway system.',
          'Delivered the Atoms for Peace speech to the United Nations.',
          'Appointed Earl Warren as chief justice.',
        ],
      },
      {
        start: '20 Jan 1957',
        clues: [
          'Sent troops to enforce school integration in Little Rock.',
          'Signed the law creating NASA.',
          'Signed the laws admitting Alaska and Hawaii as states.',
        ],
      },
    ],
  },
  {
    name: 'John F. Kennedy', aliases: ['John Fitzgerald Kennedy', 'JFK'],
    terms: [
      {
        start: '20 Jan 1961',
        clues: [
          'Established the Peace Corps.',
          'Approved the Bay of Pigs invasion.',
          'Ordered a naval quarantine during the Cuban Missile Crisis.',
        ],
      },
    ],
  },
  {
    name: 'Lyndon B. Johnson', aliases: ['Lyndon Baines Johnson', 'LBJ'],
    terms: [
      {
        start: '22 Nov 1963',
        clues: [
          'Signed the Civil Rights Act banning segregation in public accommodations.',
          'Signed the Economic Opportunity Act as part of the War on Poverty.',
          'Signed the Gulf of Tonkin Resolution authorising military action in Southeast Asia.',
        ],
      },
      {
        start: '20 Jan 1965',
        clues: [
          'Signed the law creating Medicare and Medicaid.',
          'Signed the Voting Rights Act barring discriminatory voting practices.',
          'Signed an immigration law that abolished national origins quotas.',
        ],
      },
    ],
  },
  {
    name: 'Richard Nixon', aliases: ['Richard M Nixon', 'Richard Milhous Nixon'],
    terms: [
      {
        start: '20 Jan 1969',
        clues: [
          'Created the Environmental Protection Agency.',
          'Visited China and met Mao Zedong.',
          'Signed the first strategic arms limitation agreements with the Soviet Union.',
        ],
      },
      {
        start: '20 Jan 1973',
        clues: [
          'Reached an agreement in Paris to end direct US military involvement in Vietnam.',
          'Signed the Endangered Species Act.',
          'Resigned amid the Watergate scandal.',
        ],
      },
    ],
  },
  {
    name: 'Gerald Ford', aliases: ['Gerald R Ford', 'Gerald Rudolph Ford'],
    terms: [
      {
        start: '9 Aug 1974',
        clues: [
          'Pardoned Richard Nixon.',
          'Oversaw the evacuation of Americans from Saigon.',
          'Signed the Helsinki Accords.',
        ],
      },
    ],
  },
  {
    name: 'Jimmy Carter', aliases: ['James Carter', 'James Earl Carter'],
    terms: [
      {
        start: '20 Jan 1977',
        clues: [
          'Brokered the Camp David Accords.',
          'Signed treaties to transfer control of the Panama Canal to Panama.',
          'Approved a failed rescue mission during the Iran hostage crisis.',
        ],
      },
    ],
  },
  {
    name: 'Ronald Reagan', aliases: ['Ronald Wilson Reagan'],
    terms: [
      {
        start: '20 Jan 1981',
        clues: [
          'Signed the Economic Recovery Tax Act, which cut individual income tax rates.',
          'Announced the Strategic Defense Initiative.',
          'Ordered US forces to invade Grenada.',
        ],
      },
      {
        start: '20 Jan 1985',
        clues: [
          'Signed a treaty with the Soviet Union eliminating intermediate-range missiles.',
          'Signed the Immigration Reform and Control Act, which offered legal status to certain undocumented immigrants.',
          'Signed the Tax Reform Act that simplified the federal income tax code.',
        ],
      },
    ],
  },
  {
    name: 'George H. W. Bush',
    aliases: ['George HW Bush', 'George Herbert Walker Bush', 'HW Bush', 'H W Bush', 'HW', 'H W'],
    terms: [
      {
        start: '20 Jan 1989',
        clues: [
          'Led the coalition that drove Iraqi forces out of Kuwait.',
          'Signed the Americans with Disabilities Act.',
          'Negotiated the North American Free Trade Agreement.',
        ],
      },
    ],
  },
  {
    name: 'Bill Clinton', aliases: ['William Clinton', 'William Jefferson Clinton'],
    terms: [
      {
        start: '20 Jan 1993',
        clues: [
          'Signed the law implementing the North American Free Trade Agreement.',
          'Overhauled federal welfare benefits.',
          'Signed the law guaranteeing eligible workers unpaid family and medical leave.',
        ],
      },
      {
        start: '20 Jan 1997',
        clues: [
          'Approved NATO air strikes during the Kosovo conflict.',
          'Signed the Balanced Budget Act.',
          'Was impeached by the House and acquitted by the Senate.',
        ],
      },
    ],
  },
  {
    name: 'George W. Bush', aliases: ['George Walker Bush', 'W Bush', 'W'],
    terms: [
      {
        start: '20 Jan 2001',
        clues: [
          'Launched the war in Afghanistan after the September 11 attacks.',
          'Signed the No Child Left Behind Act.',
          'Ordered the invasion of Iraq.',
        ],
      },
      {
        start: '20 Jan 2005',
        clues: [
          'Nominated John Roberts as chief justice after William Rehnquist’s death.',
          'Announced a troop surge in Iraq.',
          'Signed the emergency financial rescue law that created the Troubled Asset Relief Program.',
        ],
      },
    ],
  },
  {
    name: 'Barack Obama', aliases: ['Barack Hussein Obama'],
    terms: [
      {
        start: '20 Jan 2009',
        clues: [
          'Signed the Affordable Care Act.',
          'Authorised the raid that killed Osama bin Laden.',
          'Signed the Dodd–Frank financial reform law.',
        ],
      },
      {
        start: '20 Jan 2013',
        clues: [
          'Restored diplomatic relations with Cuba.',
          'His administration negotiated an agreement limiting Iran’s nuclear programme.',
          'Joined the Paris climate agreement.',
        ],
      },
    ],
  },
  {
    name: 'Donald Trump', tenure: 'First presidency', aliases: ['Donald J Trump', 'Donald John Trump'],
    terms: [
      {
        start: '20 Jan 2017',
        clues: [
          'Signed the Tax Cuts and Jobs Act.',
          'Replaced NAFTA with the US–Mexico–Canada Agreement.',
          'Launched Operation Warp Speed to accelerate COVID vaccine development.',
        ],
      },
    ],
  },
  {
    name: 'Joe Biden', aliases: ['Joseph Biden', 'Joseph R Biden', 'Joseph Robinette Biden'],
    terms: [
      {
        start: '20 Jan 2021',
        clues: [
          'Completed the withdrawal of US troops from Afghanistan.',
          'Signed the bipartisan infrastructure law.',
          'Funded domestic semiconductor manufacturing through the CHIPS and Science Act.',
        ],
      },
    ],
  },
  {
    name: 'Donald Trump', tenure: 'Second presidency', aliases: ['Donald J Trump', 'Donald John Trump'],
    terms: [
      {
        start: '20 Jan 2025',
        clues: [
          'Declared a new national emergency at the southern border.',
          'Ordered a second US withdrawal from the Paris climate agreement.',
          'Announced sweeping reciprocal tariffs on imports.',
        ],
      },
    ],
  },
];
