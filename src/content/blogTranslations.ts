export type BlogLanguage = 'ha' | 'yo' | 'ig' | 'pcm';

export interface TranslatedArticle {
  sourceSlug: string;
  slug: string;
  title: string;
  description: string;
  category: string;
  readTime: string;
  sections: { heading: string; paragraphs: string[]; bullets?: string[] }[];
}

export const BLOG_LANGUAGES = [
  { code: 'ha' as const, name: 'Hausa', nativeName: 'Hausa', path: 'ha' },
  { code: 'yo' as const, name: 'Yoruba', nativeName: 'Èdè Yorùbá', path: 'yo' },
  { code: 'ig' as const, name: 'Igbo', nativeName: 'Asụsụ Igbo', path: 'ig' },
  { code: 'pcm' as const, name: 'Nigerian Pidgin', nativeName: 'Naija Pidgin', path: 'pcm' },
];

export const TRANSLATED_ARTICLES: Record<BlogLanguage, TranslatedArticle[]> = {
  ha: [
    {
      sourceSlug: 'complete-guide-secure-payments-naijalancers',
      slug: 'cikakken-jagorar-biyan-kudi-lafiya-naijalancers',
      title: 'Cikakken Jagora kan Yadda Ake Biyan Kuɗi Lafiya a NaijaLancers',
      description: 'Koyi yadda NC, biyan kuɗin oda, kariyar escrow, kuɗaɗen caji da hanyoyin cire kuɗi suke aiki a NaijaLancers. Ka tabbatar da bayanan da ke cikin manhajar kafin biyan kuɗi.',
      category: 'Biyan Kuɗi da Tsaro',
      readTime: '9 min read',
      sections: [
        { heading: 'Me ya sa tsaron biyan kuɗi yake da muhimmanci?', paragraphs: [
          'Biyan kuɗi ko karɓar kuɗi ta intanet na iya zama ƙalubale ga masu sana’ar freelance a Najeriya. Rashin fahimtar yarjejeniya, juyar da kuɗin banki, ko rashin amincewa tsakanin mai aiki da ma’aikaci na iya jawo matsala. NaijaLancers na samar da kayan aikin biyan kuɗi da sarrafa oda domin taimaka wa masu amfani su bi diddigin mu’amalarsu.',
          'Kariyar da ake samu tana danganta da nau’in ciniki da bayanin da aka nuna a shafin biyan kuɗi. Kada ka ɗauka cewa duk wani sayayya, kwas ko aiki yana amfani da tsarin escrow iri ɗaya. Ka karanta sharuddan cinikin kafin ka biya.'
        ]},
        { heading: 'Abubuwa huɗu da za su taimaka wajen kare biyan kuɗi', paragraphs: [
          'NC (NaijaCoins) kuɗin cikin dandali ne da ake amfani da shi a wasu mu’amalolin NaijaLancers. Ba asusun banki ba ne. Hanyoyin saka kuɗi, musanya, iyaka da kuɗin caji na iya sauyawa; saboda haka ka dogara da hanyoyin da aka nuna a shafin Wallet naka a lokacin da kake amfani da shi.',
          'Escrow ba ya aiki kai tsaye a kan kowane ciniki. Ka fara aiki ne kawai idan shafin oda ya tabbatar a sarari cewa an karɓi kuɗin bisa tsarin escrow kuma ya nuna sharuddan sakin kuɗin.',
          'Kare PIN ɗin cinikinka mai lambobi huɗu, kalmar sirri da lambobin tabbatarwa. Idan an samu matsala, yi amfani da zaɓin taimako ko kai ƙara da ke kan wannan cinikin, tare da lambar oda da shaidun da suka dace.'
        ], bullets: ['Duba adadin kuɗi da kuɗin caji kafin tabbatarwa.', 'Karanta sharuddan sokewa da mayar da kuɗi.', 'Tabbatar da hanyar cire kuɗi, hanyar sadarwa da adireshin karɓa.', 'Ajiye rasit da lambar ciniki har sai an kammala.']},
        { heading: 'Yadda mai sayarwa zai karɓi kuɗinsa', paragraphs: [
          'Bayan an kammala oda kuma dandali ya nuna cewa kuɗin suna samuwa, duba adadin da za ka iya cirewa a Wallet. Hanyoyin cire kuɗi da ake samu na iya danganta da tantance asusu, mai samar da sabis da wurin da kake.',
          'Ka tabbatar da irin kuɗin da za a aika, hanyar sadarwa, bayanan adireshin karɓa, kuɗin caji da lokacin da aka kiyasta kafin ka aika buƙatar cire kuɗi.'
        ]},
        { heading: 'Tsaron asusu da abin da ya kamata ka tuna', paragraphs: [
          'Kada ka ba kowa kalmar sirri, PIN ko lambar OTP, ko da ya ce shi ma’aikacin tallafi ne. Yi amfani da shafin ko manhajar NaijaLancers ta hukuma, ka duba tarihin cinikinka, sannan ka sanar da tallafi idan ka ga abin da ba ka gane ba.',
          'Ko kana ɗaukar ma’aikaci ko kana bayar da sabis, ka bi umarnin da aka nuna wa wannan ciniki, ka rubuta yarjejeniya, kuma kada ka ɗauki kuɗin cikin dandali a matsayin tabbataccen ajiyar banki.'
        ]}
      ]
    },
    {
      sourceSlug: 'how-escrow-protects-freelancers-and-clients',
      slug: 'yadda-escrow-ke-kare-mai-aiki-da-kwastoma',
      title: 'Yadda Escrow ke Kare Masu Freelance da Kwastomomi a NaijaLancers',
      description: 'Fahimci yadda escrow ke aiki a kan wasu ododi, yadda ake duba sharuddan ciniki, soke oda da kai rahoton matsalar biyan kuɗi.',
      category: 'Escrow da Amincewa',
      readTime: '7 min read',
      sections: [
        { heading: 'Menene escrow a sauƙaƙe?', paragraphs: [
          'Escrow tsari ne da ake riƙe kuɗi na ɗan lokaci har sai an cika sharuddan da mai saye da mai sayarwa suka amince da su. Ka tabbatar da cewa shafin biyan kuɗin odarka ya nuna escrow kafin ka ɗauka cewa an tanadi kuɗin.',
          'Ka yi tunanin akwatin ajiya mai kulle: mai saye ya biya, mai sayarwa ya ga tabbacin biyan kuɗi, sannan a saki kuɗin bisa sharuddan da aka amince da su. Idan an samu saɓani, a bi tsarin kai ƙara da aka tanada.'
        ]},
        { heading: 'Matakan oda da ke amfani da escrow', paragraphs: [
          'Da farko, mai saye ya zaɓi sabis ya biya ta hanyar da dandali ya nuna. Ka jira tabbacin oda da matsayin biyan kuɗi kafin fara aiki.',
          'Mai sayarwa ya karɓi sanarwa, sannan ya yi aikin da aka amince da shi. A riƙa adana saƙonni, bayanin aikin da duk shaidar isar da aiki.',
          'Bayan isar da aiki, mai saye zai duba sakamakon ya amince ko ya nemi gyara. Dandali zai sabunta matsayin oda da biyan kuɗi. Ka duba tarihin ciniki don tabbatar da sakin kuɗi na gaske.'
        ]},
        { heading: 'Idan an samu saɓani ko ana son sokewa', paragraphs: [
          'Idan ba a cimma matsaya ba, yi amfani da zaɓin Raise Dispute ko hanyar tallafi da aka nuna a odar. Aika lambar oda, saƙonnin yarjejeniya da shaidar aikin. Lokacin duba ƙara na iya bambanta; kada ka ɗauka cewa akwai tabbataccen wa’adin warwarewa sai dai idan manufar yanzu ta faɗa.'
        ], bullets: ['Kar ka fara aiki bisa saƙon chat kaɗai; jira tabbacin biyan kuɗi.', 'Ka ajiye yarjejeniya da duk saƙonni a dandali.', 'Escrow ba ya kawar da duk haɗarin zamba ko matsalar mai samar da biyan kuɗi.', 'Ka duba kuɗin caji, sharuddan mayar da kuɗi da lokacin cire kuɗi a cikin manhaja.']},
        { heading: 'Manyan ayyuka da biyan kuɗi bisa matakai', paragraphs: [
          'Idan aikin babba ne, ku rubuta abin da za a kawo, lokacin dubawa da matakan biyan kuɗi kafin fara aiki. Yi amfani da fasalin milestone ne kawai idan yana nan a wannan aikin kuma an bayyana yadda ake saka kuɗi da sakin kowane mataki.'
        ]},
        { heading: 'Abin da ya kamata ka tuna', paragraphs: [
          'Escrow na iya taimaka wa mai saye da mai sayarwa su fahimci yadda za a riƙe kuɗi da lokacin da za a sake su. Amma dole ne ka duba sharuddan wannan oda, tabbatar da matsayin kuɗi, kuma ka adana shaidu. Hanyar dandali ba ta maye gurbin taka-tsantsan ba.'
        ]}
      ]
    },
    {
      sourceSlug: 'how-to-hire-trusted-freelancers-in-nigeria',
      slug: 'yadda-ake-daukar-amintattun-freelancers-a-najeriya',
      title: 'Yadda Ake Ɗaukar Amintattun Freelancers a Najeriya ta NaijaLancers',
      description: 'Jagora ga masu kasuwanci kan duba bayanan freelancer, tantance ƙwarewa, rubuta buƙatar aiki da yin taka-tsantsan kafin biyan kuɗi.',
      category: 'Jagorar Daukar Ma’aikata',
      readTime: '8 min read',
      sections: [
        { heading: 'Fara da bayyana aikin da kake buƙata', paragraphs: [
          'Najeriya na da masu zane, masu gina shafukan yanar gizo, marubuta, masu tallata kaya da ƙwararrun fasaha. Abu mafi muhimmanci shi ne ka san irin aikin da kake buƙata, kasafin kuɗinka da lokacin da kake so a kammala shi.',
          'Idan AI Hire Assistant yana samuwa a asusunka, zai iya taimaka maka ka tsara buƙatarka da nemo masu ƙwarewar da ta dace. Ka duba shawarwarin da aka bayar da kanka kafin yanke shawara.'
        ]},
        { heading: 'Duba bayanan freelancer da shaidar aikinsa', paragraphs: [
          'Karanta bayanin martabarsa, ayyukan da ya kammala, ra’ayoyin kwastomomi da misalan ayyukansa. Ka tabbatar da cewa an bayyana irin tantancewar da aka yi masa; kada ka ɗauki wata alama ko maki a matsayin tabbacin cewa ba za a taɓa samun matsala ba.',
          'Ka nemi misalan ayyuka masu kama da naka. Idan aikin gwaji ne ko aikin kansa, ya kamata a bayyana hakan a fili.'
        ], bullets: ['Duba ƙwarewar da aka nuna da ayyukan da aka kammala.', 'Karanta ra’ayoyin kwastomomi cikin hankali.', 'Tantance lokacin isar da aiki da yadda yake sadarwa.', 'Kwatanta farashi da abin da za a kawo.']},
        { heading: 'Rubuta takaitacciyar buƙatar aiki mai ma’ana', paragraphs: [
          'Ka bayyana abin da kake son a yi, tsarin da kake so, kasafin kuɗi, ranar ƙarshe da misalin abin da kake so. Buƙata bayyananniya tana rage rashin fahimta kuma tana taimaka wa freelancer ya san ko zai iya ɗaukar aikin.'
        ]},
        { heading: 'Biya ta hanyar da dandali ya tabbatar', paragraphs: [
          'Kafin biyan kuɗi, karanta shafin checkout da sharuddan wannan oda. Idan an tabbatar da escrow, ka bi matakan da aka nuna. Kada ka tura kuɗi zuwa wani asusun waje saboda wani ya roƙe ka; idan ka fita daga tsarin dandali, kariyar da ke cikin odar na iya rasa aiki.',
          'Ga manyan ayyuka, ku rubuta matakai, abin da za a kawo da lokacin dubawa. Yi amfani da milestone ne kawai idan yana samuwa a wannan kwangilar.'
        ]},
        { heading: 'Bayan kammala aiki', paragraphs: [
          'Duba abin da aka kawo idan ya dace da yarjejeniya. Idan akwai gyara, bayyana shi cikin ladabi da takamaiman bayani. Idan an samu saɓani, yi amfani da hanyar dispute ko tallafi da aka nuna a odar tare da shaidu.',
          'Ka bar ra’ayi na gaskiya bayan aikin. Ra’ayi mai adalci yana taimaka wa sauran masu saye su yanke shawara.'
        ]}
      ]
    }
  ],
  yo: [
    {
      sourceSlug: 'complete-guide-secure-payments-naijalancers',
      slug: 'itosona-pipe-ailewu-naijalancers',
      title: 'Ìtọ́sọ́nà Pípé Sí Bí A Ṣe Lè San Owó Láìléwu lórí NaijaLancers',
      description: 'Kọ́ bí NC, ìsanwó iṣẹ́, escrow, owó ìṣàkóso àti àwọn ọ̀nà yíyọ owó ṣe ń ṣiṣẹ́. Ṣàyẹ̀wò ohun tí app náà fi hàn kí o tó san owó.',
      category: 'Ìsanwó àti Ààbò',
      readTime: '9 min read',
      sections: [
        { heading: 'Ìdí tí ààbò ìsanwó fi ṣe pàtàkì', paragraphs: [
          'Fífi owó ránṣẹ́ tàbí gbígba owó lórí Íńtánẹ́ẹ̀tì lè nira fún àwọn freelancer ní Nàìjíríà. Àìgbọ́ye lórí àdéhùn, ìṣòro ìsanwó banki àti àìní ìgbẹ́kẹ̀lé láàárín oníbàárà àti ẹni tó ń ṣe iṣẹ́ lè fa ìjà. NaijaLancers ní àwọn irinṣẹ́ ìsanwó àti ìṣàkóso order láti jẹ́ kí àwọn olùlò lè tọ́pasẹ̀ ìdúnàádúrà wọn.',
          'Ààbò tó wà sinmi lórí irú ìdúnàádúrà àti ohun tí ojú-ìwé ìsanwó pàtó náà sọ. Má ṣe rò pé gbogbo rírà, ẹ̀kọ́ tàbí iṣẹ́ ló ní escrow kan náà. Ka àwọn òfin ìsanwó kí o tó tẹ̀síwájú.'
        ]},
        { heading: 'Àwọn ohun mẹ́rin tó ń ṣèrànwọ́ fún ààbò ìsanwó', paragraphs: [
          'NC (NaijaCoins) jẹ́ owó inú pẹpẹ fún àwọn ìdúnàádúrà tí NaijaLancers ń gbà. Kì í ṣe àkọọ́lẹ̀ banki. Ọ̀nà fífi owó kún un, owó ìṣàkóso àti ààlà lè yí padà, nítorí náà lo àwọn ọ̀nà tí Wallet rẹ fi hàn ní àkókò náà.',
          'Escrow kì í ṣiṣẹ́ fún gbogbo ìdúnàádúrà láìsí ìmúdájú. Bẹ̀rẹ̀ iṣẹ́ lẹ́yìn tí ojú-ìwé order bá fi hàn kedere pé escrow wà àti pé ó ti ṣàlàyé ìlànà ìtúsílẹ̀ owó.',
          'Pa PIN ìdúnàádúrà rẹ tó ní nọ́ńbà mẹ́rin, ọ̀rọ̀ aṣínà àti kóòdù ìmúdájú mọ́. Tí ìṣòro bá wáyé, lo ọ̀nà dispute tàbí support tó wà lórí order náà.'
        ], bullets: ['Ṣàyẹ̀wò iye owó àti owó ìṣàkóso kí o tó fọwọ́ sí i.', 'Ka òfin ìfagilé àti ìpadà owó.', 'Ṣàyẹ̀wò ọ̀nà yíyọ owó àti àlàyé ibi tí a ó ti gbà á.', 'Pa receipt àti nọ́ńbà ìdúnàádúrà mọ́.']},
        { heading: 'Bí ẹni tó ṣe iṣẹ́ ṣe lè gba owó rẹ̀', paragraphs: [
          'Lẹ́yìn tí order bá parí tí pẹpẹ sì fi hàn pé owó náà ti wà fún yíyọ, ṣàyẹ̀wò withdrawable balance nínú Wallet. Ọ̀nà yíyọ owó lè dá lórí ìmúdájú àkọọ́lẹ̀, olùpèsè ìsanwó àti ibi tí o wà.',
          'Ṣàyẹ̀wò irú owó, network, àdírẹ́sì ìgbàgbọ́, owó ìṣàkóso àti àkókò tí a fojú díwọ̀n kí o tó fi ìbéèrè yíyọ owó ránṣẹ́.'
        ]},
        { heading: 'Ààbò àkọọ́lẹ̀ àti ohun tó yẹ kí o rántí', paragraphs: [
          'Má ṣe fún ẹnikẹ́ni ní ọ̀rọ̀ aṣínà, PIN tàbí OTP, kódà bí ẹni náà bá sọ pé òṣìṣẹ́ support ni. Lo ojú-òpó tàbí app NaijaLancers tó jẹ́ ti gidi, ṣàyẹ̀wò ìtàn ìdúnàádúrà rẹ, kí o sì ròyìn ohun tí o kò mọ̀.',
          'Yálà o ń gba freelancer síṣẹ́ tàbí o ń ta iṣẹ́ rẹ, tẹ̀lé ìtọ́sọ́nà ìsanwó fún order náà, pa ẹ̀rí mọ́, má sì ka owó inú pẹpẹ sí owó ìfowópamọ́ banki tí a ti ṣe ìdánilójú.'
        ]}
      ]
    },
    {
      sourceSlug: 'how-escrow-protects-freelancers-and-clients',
      slug: 'bi-escrow-se-n-daabobo-freelancers-ati-onibara',
      title: 'Bí Escrow Ṣe Ń Dáàbò Bo Freelancer àti Oníbàárà lórí NaijaLancers',
      description: 'Lóye bí escrow ṣe ń ṣiṣẹ́ fún àwọn order kan, bí a ṣe ń ṣàyẹ̀wò òfin ìsanwó, fagilé order àti ròyìn ìṣòro ìsanwó.',
      category: 'Escrow àti Ìgbẹ́kẹ̀lé',
      readTime: '7 min read',
      sections: [
        { heading: 'Kí ni escrow?', paragraphs: [
          'Escrow jẹ́ ètò tí a fi ń tọ́jú owó títí tí àwọn ipò tí ẹni tó rà àti ẹni tó ń ta ti fohùn ṣọ̀kan yóò fi ṣẹ. Ṣàyẹ̀wò ojú-ìwé ìsanwó àti ipò order láti mọ̀ bóyá escrow wà fún ìdúnàádúrà náà.',
          'Rò ó bí àpótí owó tí a ti ti pa: ẹni tó rà fi owó sínú rẹ̀, ẹni tó ń ṣe iṣẹ́ rí ìmúdájú, lẹ́yìn náà ni a ó tú owó sílẹ̀ nígbà tí àwọn òfin bá ṣẹ. Tí ìjà bá wáyé, tẹ̀lé ọ̀nà dispute tí pẹpẹ pèsè.'
        ]},
        { heading: 'Àwọn ìgbésẹ̀ order tí escrow wà fún', paragraphs: [
          'Ẹni tó rà yan iṣẹ́, ó san owó ní ọ̀nà tí app náà fi hàn, ó sì dúró de ìmúdájú àti ipò ìsanwó kí iṣẹ́ tó bẹ̀rẹ̀.',
          'Ẹni tó ń ṣe iṣẹ́ gba ìfitónilétí, ó sì ṣe ohun tí ẹ̀yin méjèèjì fohùn ṣọ̀kan. Pa àwọn ìjíròrò, àlàyé iṣẹ́ àti ẹ̀rí fífi iṣẹ́ ránṣẹ́ mọ́.',
          'Lẹ́yìn fífi iṣẹ́ ránṣẹ́, ẹni tó rà lè fọwọ́ sí i tàbí béèrè àtúnṣe. Ṣàyẹ̀wò ìtàn ìdúnàádúrà láti mọ̀ pé a ti tú owó sílẹ̀ gan-an.'
        ]},
        { heading: 'Tí ìṣòro tàbí àìfohùnṣọ̀kan bá wáyé', paragraphs: [
          'Lo Raise Dispute tàbí ọ̀nà support tó wà lórí order náà. Pèsè nọ́ńbà order, ìjíròrò àti ẹ̀rí iṣẹ́. Àkókò ìṣàyẹ̀wò lè yàtọ̀; má ṣe retí àkókò pàtó bí òfin tó wà lọ́wọ́lọ́wọ́ kò bá sọ bẹ́ẹ̀.'
        ], bullets: ['Má ṣe bẹ̀rẹ̀ iṣẹ́ lórí ìlérí chat nìkan; dúró de ìmúdájú ìsanwó.', 'Pa àdéhùn àti ìjíròrò mọ́ lórí pẹpẹ.', 'Escrow kò mú gbogbo ewu jìbìtì tàbí ìṣòro olùpèsè ìsanwó kúrò.', 'Ṣàyẹ̀wò owó ìṣàkóso àti òfin ìpadà owó.']},
        { heading: 'Àwọn iṣẹ́ ńlá àti ìsanwó ní ìpele', paragraphs: [
          'Fún iṣẹ́ ńlá, kọ ohun tí a ó ṣe, ọjọ́ àyẹ̀wò àti ìpele ìsanwó sílẹ̀ kí iṣẹ́ tó bẹ̀rẹ̀. Lo milestone bí ó bá wà lórí iṣẹ́ náà tí òfin rẹ̀ sì ṣàlàyé bí a ṣe ń fi owó sí i àti tú u sílẹ̀.'
        ]},
        { heading: 'Ohun pàtàkì láti rántí', paragraphs: [
          'Escrow lè ran ẹni tó rà àti ẹni tó ń ṣe iṣẹ́ lọ́wọ́ láti lóye bí a ṣe ń tọ́jú owó àti ìgbà tí a ó tú u sílẹ̀. Ṣùgbọ́n o ṣì gbọ́dọ̀ ṣàyẹ̀wò òfin order, ipò ìsanwó àti ẹ̀rí. Ilana pẹpẹ kò rọ́pò ìṣọ́ra rẹ.'
        ]}
      ]
    },
    {
      sourceSlug: 'how-to-hire-trusted-freelancers-in-nigeria',
      slug: 'bi-a-se-le-gba-freelancers-ti-a-gbẹkẹle-ni-nigeria',
      title: 'Bí A Ṣe Lè Gba Àwọn Freelancer Tí A Gbẹ́kẹ̀lé sí Iṣẹ́ ní Nàìjíríà Pẹ̀lú NaijaLancers',
      description: 'Ìtọ́sọ́nà fún oníṣòwò láti ṣàyẹ̀wò profaili freelancer, ẹ̀rí iṣẹ́, àlàyé iṣẹ́ àti ìgbésẹ̀ ààbò kí wọ́n tó san owó.',
      category: 'Ìtọ́sọ́nà Gbigba Oṣiṣẹ́',
      readTime: '8 min read',
      sections: [
        { heading: 'Ṣàlàyé iṣẹ́ tí o nílò', paragraphs: [
          'Nàìjíríà ní àwọn apẹẹrẹ, developer, òǹkọ̀wé, marketer àti àwọn amòye ìmọ̀ ẹ̀rọ. Kọ́kọ́ pinnu iṣẹ́ tí o fẹ́, owó tí o lè ná àti àkókò tí o fẹ́ kí iṣẹ́ parí.',
          'Tí AI Hire Assistant bá wà lórí àkọọ́lẹ̀ rẹ, ó lè ràn ọ́ lọ́wọ́ láti ṣètò ìbéèrè rẹ àti láti rí àwọn profaili tó bá ọ mu. Ṣàyẹ̀wò àbá rẹ̀ fúnra rẹ kí o tó yan ẹni.'
        ]},
        { heading: 'Ṣàyẹ̀wò profaili àti ẹ̀rí iṣẹ́', paragraphs: [
          'Ka profaili freelancer, àwọn order tó parí, àtúnyẹ̀wò oníbàárà àti àpẹẹrẹ iṣẹ́. Mọ irú ìmúdájú tí pẹpẹ fi hàn, ṣùgbọ́n má ṣe ka àmì tàbí score sí ẹ̀rí pé ìṣòro kò lè ṣẹlẹ̀.',
          'Béèrè fún àpẹẹrẹ iṣẹ́ tó jọ tiẹ. Ó yẹ kí a sọ ní kedere bóyá iṣẹ́ náà jẹ́ ti oníbàárà, ti ara ẹni tàbí iṣẹ́ ìdánrawò.'
        ], bullets: ['Ṣàyẹ̀wò ọgbọ́n àti àwọn iṣẹ́ tó parí.', 'Ka àtúnyẹ̀wò oníbàárà.', 'Wo bóyá ẹni náà ń bá oníbàárà sọ̀rọ̀ dáadáa.', 'Fi owó wé ohun tí yóò ṣe àti àkókò.']},
        { heading: 'Kọ brief tó ṣe kedere', paragraphs: [
          'Ṣàlàyé ohun tí o fẹ́ kí a ṣe, irú àbájáde, owó, ọjọ́ ìparí àti àpẹẹrẹ tó bá ọ mu. Brief tó mọ́ kedere ń dín àìgbọ́ye kù, ó sì ń ran freelancer lọ́wọ́ láti mọ̀ bóyá ó lè ṣe iṣẹ́ náà.'
        ]},
        { heading: 'San owó ní ọ̀nà tí pẹpẹ fọwọ́ sí', paragraphs: [
          'Ka ojú-ìwé checkout àti òfin order kí o tó san owó. Tí escrow bá jẹ́ apá kan, tẹ̀lé àwọn ìgbésẹ̀ tí a fi hàn. Má ṣe fi owó ránṣẹ́ sí àkọọ́lẹ̀ òde pẹpẹ nítorí ẹnìkan béèrè; ìgbésẹ̀ bẹ́ẹ̀ lè mú kí ààbò order má ṣiṣẹ́.',
          'Fún iṣẹ́ ńlá, kọ milestone, ohun tí a ó fi ránṣẹ́ àti ọjọ́ àyẹ̀wò sílẹ̀. Lo milestone feature nìkan tí ó bá wà lórí àdéhùn náà.'
        ]},
        { heading: 'Lẹ́yìn tí iṣẹ́ bá parí', paragraphs: [
          'Ṣàyẹ̀wò bóyá ohun tí a fi ránṣẹ́ bá àdéhùn mu. Tí àtúnṣe bá yẹ, ṣàlàyé rẹ̀ ní kedere. Tí àìfohùnṣọ̀kan bá wáyé, lo ọ̀nà dispute tàbí support lórí order pẹ̀lú ẹ̀rí.',
          'Fi àtúnyẹ̀wò òtítọ́ sílẹ̀ lẹ́yìn iṣẹ́. Àtúnyẹ̀wò tó ṣe déédéé ń ran àwọn oníbàárà míì lọ́wọ́ láti ṣe ìpinnu.'
        ]}
      ]
    }
  ],
  ig: [
    {
      sourceSlug: 'complete-guide-secure-payments-naijalancers',
      slug: 'ntuziaka-ugwo-di-mma-naijalancers',
      title: 'Ntuziaka Zuru Ezu Maka Ịkwụ Ụgwọ N’enweghị Ihe Ize Ndụ na NaijaLancers',
      description: 'Mụta otu NC, ịkwụ ụgwọ order, escrow, ụgwọ ọrụ na ụzọ iwepụ ego si arụ ọrụ. Lelee ihe e gosiri n’ime ngwa tupu ịkwụ ụgwọ.',
      category: 'Ịkwụ Ụgwọ na Nchekwa',
      readTime: '9 min read',
      sections: [
        { heading: 'Ihe mere nchekwa ịkwụ ụgwọ ji dị mkpa', paragraphs: [
          'Ịkwụ mmadụ ụgwọ ma ọ bụ ịnata ego n’Ịntanet nwere ike isiri ndị freelancer na Naịjirịa ike. Esemokwu gbasara nkwekọrịta, nsogbu nnyefe ego na enweghị ntụkwasị obi nwere ike ime ka ọrụ kwụsị. NaijaLancers nwere ngwaọrụ ịkwụ ụgwọ na njikwa order iji nyere ndị ọrụ aka ịmata ihe na-eme n’azụmahịa ha.',
          'Nchekwa dị maka azụmahịa dabere n’ụdị order na ihe ibe ịkwụ ụgwọ gosiri. Echela na ịzụ ihe niile, ọmụmụ ihe ma ọ bụ ọrụ niile nwere otu escrow. Gụọ usoro azụmahịa ahụ tupu ịkwụ ụgwọ.'
        ]},
        { heading: 'Ihe anọ ga-enyere aka ichekwa ịkwụ ụgwọ', paragraphs: [
          'NC (NaijaCoins) bụ ego dị n’ime ikpo okwu maka azụmahịa NaijaLancers ụfọdụ. Ọ bụghị akaụntụ ụlọ akụ. Ụzọ itinye ego, mgbanwe, oke na ụgwọ ọrụ nwere ike ịgbanwe; jiri naanị ụzọ Wallet gị gosiri ugbu a.',
          'Escrow anaghị arụ ọrụ ozugbo n’azụmahịa niile. Malite ọrụ naanị mgbe ibe order gosiri nke ọma na escrow dị na ya ma kọwaa mgbe a ga-ahapụ ego.',
          'Debe PIN azụmahịa gị nwere mkpụrụ ọnụọgụ anọ, okwuntughe na koodu nkwenye. Ọ bụrụ na nsogbu bilie, jiri ụzọ Raise Dispute ma ọ bụ nkwado dị n’ime order ahụ.'
        ], bullets: ['Lelee ego na ụgwọ ọrụ tupu ịkwado ịkwụ ụgwọ.', 'Gụọ usoro kagbuo order na iweghachi ego.', 'Lelee ụzọ iwepụ ego, network na adreesị nnata.', 'Debe receipt na nọmba azụmahịa ruo mgbe ihe mechara.']},
        { heading: 'Otu onye nyere ọrụ ga-esi nweta ego ya', paragraphs: [
          'Mgbe order mechara ma ikpo okwu gosiri na ego dị njikere iwepụ, lelee ego ị nwere ike iwepụ na Wallet. Ụzọ iwepụ ego nwere ike ịdabere na nkwenye akaụntụ, onye na-enye ọrụ ịkwụ ụgwọ na ebe ịnọ.',
          'Tupu izipu arịrịọ iwepụ ego, lelee ụdị ego, network, adreesị nnata, ụgwọ ọrụ na oge e mere atụmatụ.'
        ]},
        { heading: 'Nchekwa akaụntụ na ihe ị ga-echeta', paragraphs: [
          'E nyere onye ọ bụla okwuntughe, PIN ma ọ bụ OTP gị, ọbụna ma onye ahụ sị na ọ bụ onye ọrụ nkwado. Jiri naanị weebụsaịtị ma ọ bụ ngwa NaijaLancers nke bụ eziokwu, lelee akụkọ azụmahịa gị, ma kọọ ihe ị maghị.',
          'Ma ị na-ewe mmadụ ọrụ ma ọ bụ na-enye ọrụ, soro ntuziaka ịkwụ ụgwọ maka order ahụ, debe ihe akaebe, ma ewerekwala ego dị n’ime ikpo okwu dịka ego ụlọ akụ e ji n’aka.'
        ]}
      ]
    },
    {
      sourceSlug: 'how-escrow-protects-freelancers-and-clients',
      slug: 'otu-escrow-si-echekwa-freelancer-na-onye-azụ',
      title: 'Otu Escrow Si Echekwa Ndị Freelancer na Ndị Ahịa na NaijaLancers',
      description: 'Ghọta otu escrow si arụ ọrụ n’ụfọdụ order, otu e si ele usoro ịkwụ ụgwọ, kagbuo order na ịkọ nsogbu ịkwụ ụgwọ.',
      category: 'Escrow na Ntụkwasị Obi',
      readTime: '7 min read',
      sections: [
        { heading: 'Gịnị bụ escrow?', paragraphs: [
          'Escrow bụ usoro a na-eji debe ego ruo mgbe emezuru ihe onye zụrụ na onye na-enye ọrụ kwenyere. Lelee ibe ịkwụ ụgwọ na ọnọdụ order iji mata ma escrow dị n’azụmahịa ahụ.',
          'Were ya dịka igbe ego e mechiri emechi: onye zụrụ etinye ego, onye na-arụ ọrụ hụ nkwenye, mgbe e mezuru nkwekọrịta ka a hapụ ego. Ọ bụrụ na esemokwu bilie, soro usoro mkpesa ikpo okwu nyere.'
        ]},
        { heading: 'Nzọụkwụ order nke nwere escrow', paragraphs: [
          'Onye zụrụ họrọ ọrụ ma kwụọ ụgwọ n’ụzọ ngwa gosiri. Chere nkwenye order na ọnọdụ ịkwụ ụgwọ tupu ịmalite ọrụ.',
          'Onye na-enye ọrụ enweta ozi ma rụọ ọrụ e kwenyere. Debe mkparịta ụka, nkọwa ọrụ na ihe akaebe nnyefe.',
          'Mgbe e nyefere ọrụ, onye zụrụ nwere ike ịkwado ya ma ọ bụ rịọ mgbanwe. Lelee akụkọ azụmahịa iji hụ na e wepụtara ego n’ezie.'
        ]},
        { heading: 'Ọ bụrụ na esemokwu ma ọ bụ nsogbu bilie', paragraphs: [
          'Jiri Raise Dispute ma ọ bụ ụzọ nkwado dị n’ime order ahụ. Nye nọmba order, ozi mkparịta ụka na ihe akaebe ọrụ. Oge nyocha nwere ike ịdị iche; echela na a ga-edozi ya n’oge a kapịrị ọnụ ma ọ bụrụ na iwu dị ugbu a ekwughị ya.'
        ], bullets: ['Amalitela ọrụ naanị n’ihi ozi chat; chere nkwenye ịkwụ ụgwọ.', 'Debe nkwekọrịta na mkparịta ụka n’ime ikpo okwu.', 'Escrow anaghị ewepụ ihe ize ndụ aghụghọ ma ọ bụ nsogbu ndị na-enye ọrụ ịkwụ ụgwọ niile.', 'Lelee ụgwọ ọrụ na usoro iweghachi ego.']},
        { heading: 'Ọrụ buru ibu na ịkwụ ụgwọ n’ọkwa', paragraphs: [
          'Maka nnukwu ọrụ, dee ihe a ga-arụpụta, oge nyocha na ọkwa ịkwụ ụgwọ tupu ọrụ amalite. Jiri milestone naanị ma ọ bụrụ na ọ dị n’ọrụ ahụ ma usoro ya kọwaa etu e si etinye ma hapụ ego.'
        ]},
        { heading: 'Ihe dị mkpa ịcheta', paragraphs: [
          'Escrow nwere ike inyere onye zụrụ na onye na-enye ọrụ aka ịghọta otu e si debe ego na mgbe a ga-ahapụ ya. Ma ị ga-enyocha usoro order, ọnọdụ ịkwụ ụgwọ na ihe akaebe. Usoro ikpo okwu anaghị anọchi anya ịkpachara anya.'
        ]}
      ]
    },
    {
      sourceSlug: 'how-to-hire-trusted-freelancers-in-nigeria',
      slug: 'otu-esi-ewe-onye-freelancer-a-tukwasiri-obi-na-naijiria',
      title: 'Otu E Si Ewe Ndị Freelancer A Tụkwasịrị Obi n’ọrụ na Naịjirịa site na NaijaLancers',
      description: 'Ntuziaka maka azụmahịa iji lelee profaịlụ freelancer, ihe akaebe ọrụ, nkọwa ọrụ na usoro nchekwa tupu ịkwụ ụgwọ.',
      category: 'Ntuziaka Ịnye Ọrụ',
      readTime: '8 min read',
      sections: [
        { heading: 'Kọwaa ọrụ ị chọrọ', paragraphs: [
          'Naịjirịa nwere ndị na-emepụta eserese, ndị na-ewu weebụsaịtị, ndị ode akwụkwọ, ndị na-azụ ahịa na ndị ọkachamara teknụzụ. Buru ụzọ mara ọrụ ị chọrọ, ego ị ga-emefu na ụbọchị ị chọrọ ka ọrụ gwụ.',
          'Ọ bụrụ na AI Hire Assistant dị na akaụntụ gị, ọ nwere ike inyere gị ịhazi ihe ị chọrọ ma chọta profaịlụ nwere nka kwesịrị ekwesị. Lelee ndụmọdụ ya n’onwe gị tupu ịhọrọ onye.'
        ]},
        { heading: 'Lelee profaịlụ na ihe akaebe ọrụ', paragraphs: [
          'Gụọ profaịlụ freelancer, order ndị o mechara, nyocha ndị ahịa na ihe atụ ọrụ ya. Mara ụdị nkwenye ikpo okwu gosiri; ewerela akara ma ọ bụ score dịka nkwa na nsogbu agaghị eme.',
          'Rịọ ihe atụ ọrụ yiri nke gị. Ekwesịrị ịkọwa ma ọ bụ ọrụ onye ahịa, ọrụ onwe ya ma ọ bụ ọrụ nnwale.'
        ], bullets: ['Lelee nka na ọrụ ndị e mechara.', 'Gụọ nyocha ndị ahịa nke ọma.', 'Lelee oge nnyefe na nkwurịta okwu.', 'Tụnyere ọnụahịa na ihe a ga-enweta.']},
        { heading: 'Dee nkọwa ọrụ doro anya', paragraphs: [
          'Kọwaa ihe ịchọrọ ka e mee, ụdị nsonaazụ, mmefu ego, ụbọchị ngwụcha na ihe atụ ga-enyere aka. Nkọwa doro anya na-ebelata nghọtahie ma nyere freelancer aka ịmata ma ọ ga-arụ ọrụ ahụ.'
        ]},
        { heading: 'Kwụọ ụgwọ n’ụzọ ikpo okwu kwadoro', paragraphs: [
          'Gụọ ibe checkout na usoro order tupu ịkwụ ụgwọ. Ọ bụrụ na escrow dị, soro usoro e gosiri. Ezipụla ego n’èzí ikpo okwu naanị n’ihi na mmadụ rịọrọ; nke ahụ nwere ike ime ka nchekwa order ghara ịdị.',
          'Maka nnukwu ọrụ, dee ọkwa ọrụ, ihe a ga-enyefe na ụbọchị nyocha. Jiri milestone naanị ma ọ bụrụ na ọ dị na nkwekọrịta ahụ.'
        ]},
        { heading: 'Mgbe ọrụ gwụsịrị', paragraphs: [
          'Lelee ma ihe e nyefere dabara na nkwekọrịta. Ọ bụrụ na mgbanwe dị mkpa, kọwaa ya nke ọma. Ọ bụrụ na esemokwu bilie, jiri ụzọ dispute ma ọ bụ nkwado dị n’ime order ahụ ma tinye ihe akaebe.',
          'Hapụ nyocha ziri ezi mgbe ọrụ gwụsịrị. Nyocha ziri ezi na-enyere ndị ahịa ndị ọzọ aka ime mkpebi.'
        ]}
      ]
    }
  ],
  pcm: [
    {
      sourceSlug: 'complete-guide-secure-payments-naijalancers',
      slug: 'complete-guide-safe-payment-naijalancers',
      title: 'Complete Guide to Safe Payment for NaijaLancers',
      description: 'Understand how NC, order payment, escrow, fees and withdrawal options work. Always check wetin the app show before you pay.',
      category: 'Payment & Security',
      readTime: '9 min read',
      sections: [
        { heading: 'Why safe payment matter', paragraphs: [
          'To pay person or collect money online fit bring wahala for freelancers for Nigeria. People fit misunderstand agreement, bank transfer fit get issue, and buyer or seller fit no trust each other. NaijaLancers get payment and order tools wey help users follow wetin dey happen for their transactions.',
          'The protection wey dey available depend on the kind transaction and wetin the checkout page show. No assume say every purchase, course or job dey use the same escrow process. Read the terms for that transaction before you pay.'
        ]},
        { heading: 'Four things wey help protect payment', paragraphs: [
          'NC (NaijaCoins) na balance wey dey inside the platform for supported NaijaLancers transactions. E no be bank account. Ways to fund am, convert am, fees and limits fit change, so use only the options wey your Wallet show at that time.',
          'Escrow no dey apply automatically to every transaction. Start work only when the order checkout clearly confirm say escrow dey active and show the conditions for releasing the money.',
          'Keep your four-digit transaction PIN, password and verification codes private. If problem happen, use the dispute or support option wey dey for that order.'
        ], bullets: ['Check the amount and fees before you confirm.', 'Read cancellation and refund rules.', 'Confirm withdrawal method, network and receiving address.', 'Keep receipt and transaction reference.']},
        { heading: 'How freelancer fit receive money', paragraphs: [
          'After order finish and the platform show say the money don become available, check your withdrawable balance for Wallet. The options wey you fit use fit depend on account verification, payment provider and your location.',
          'Before you request withdrawal, confirm the asset, network, receiving details, fees and estimated processing time.'
        ]},
        { heading: 'Account security and wetin you suppose remember', paragraphs: [
          'No give anybody your password, PIN or OTP, even if the person claim say na support staff. Use the official NaijaLancers website or app, check your transaction history, and report any transaction wey you no recognise.',
          'Whether you dey hire person or you dey offer service, follow the payment instructions for that exact order, keep evidence, and no treat platform balance like guaranteed bank deposit.'
        ]}
      ]
    },
    {
      sourceSlug: 'how-escrow-protects-freelancers-and-clients',
      slug: 'how-escrow-protect-freelancers-and-clients',
      title: 'How Escrow Dey Protect Freelancers and Clients for NaijaLancers',
      description: 'Understand how escrow dey work for some orders, how to check payment terms, cancel order and report payment problem.',
      category: 'Escrow & Trust',
      readTime: '7 min read',
      sections: [
        { heading: 'Wetin be escrow?', paragraphs: [
          'Escrow na arrangement wey hold money until buyer and seller meet the conditions wey dem agree on. Check the checkout page and order status to confirm whether that particular transaction get escrow.',
          'Think am like locked box: buyer put money, seller see payment confirmation, then platform release the money when the agreed conditions happen. If disagreement show, follow the dispute process wey the platform provide.'
        ]},
        { heading: 'The steps for order wey get escrow', paragraphs: [
          'Buyer choose service and pay through the method wey the app show. Wait for order confirmation and payment status before work start.',
          'Seller receive notification and do the work wey both sides agree on. Keep project messages, work details and delivery evidence.',
          'After delivery, buyer fit approve am or request correction. Check transaction history to confirm say money don actually release; no assume say every release get the same timing.'
        ]},
        { heading: 'If problem or disagreement happen', paragraphs: [
          'Use Raise Dispute or the support option wey dey inside the order. Provide order reference, messages and evidence. Review time fit differ, so no assume fixed deadline unless the current policy state am.'
        ], bullets: ['No start work because of chat promise alone; wait for payment confirmation.', 'Keep agreement and messages inside the platform.', 'Escrow no remove every fraud or payment-provider risk.', 'Check fees, refund rules and withdrawal timing.']},
        { heading: 'Big projects and milestone payment', paragraphs: [
          'For big work, write down deliverables, review dates and payment stages before work start. Use milestone only if the feature dey available for that job and the terms explain how each stage go get funding and release.'
        ]},
        { heading: 'The main thing to remember', paragraphs: [
          'Escrow fit help buyer and seller understand how money go dey held and when dem fit release am. But you still need check the order terms, payment status and evidence. Platform process no replace personal caution.'
        ]}
      ]
    },
    {
      sourceSlug: 'how-to-hire-trusted-freelancers-in-nigeria',
      slug: 'how-to-hire-trusted-freelancers-nigeria',
      title: 'How to Hire Trusted Freelancers for Nigeria with NaijaLancers',
      description: 'Guide for business owners on how to check freelancer profile, work samples, project brief and safety steps before payment.',
      category: 'Hiring Guide',
      readTime: '8 min read',
      sections: [
        { heading: 'First, explain the work wey you need', paragraphs: [
          'Nigeria get talented designers, developers, writers, marketers and tech professionals. First decide the exact work you need, your budget and when you want the work to finish.',
          'If AI Hire Assistant dey available for your account, e fit help you arrange your request and find profiles with matching skills. Still review the suggestions yourself before you choose person.'
        ]},
        { heading: 'Check freelancer profile and work samples', paragraphs: [
          'Read the freelancer profile, completed orders, client reviews and portfolio. Check the verification information wey the platform show, but no treat any badge or score as guarantee say problem no fit happen.',
          'Ask for samples wey resemble your project. Make sure dem explain whether na client work, personal project or practice sample.'
        ], bullets: ['Check skills and completed work.', 'Read client reviews carefully.', 'Look at delivery time and communication.', 'Compare price with the work wey dem promise.']},
        { heading: 'Write clear project brief', paragraphs: [
          'Explain wetin you want, the expected result, budget, deadline and any example wey fit help. Clear brief reduce misunderstanding and help freelancer know whether dem fit handle the work.'
        ]},
        { heading: 'Pay through the method wey platform confirm', paragraphs: [
          'Read checkout page and order terms before payment. If escrow dey confirmed for that order, follow the steps wey dem show. No send money outside the platform because somebody ask you; you fit lose the protection attached to the order.',
          'For big projects, write down stages, deliverables and review dates. Use milestone feature only if e dey available for that contract.'
        ]},
        { heading: 'After the work finish', paragraphs: [
          'Check whether the work match wetin una agree. If correction dey needed, explain am clearly. If disagreement happen, use the dispute or support route wey dey inside the order and provide evidence.',
          'Leave honest review after the work. Fair feedback help other clients make better decision.'
        ]}
      ]
    }
  ]
};

export function getTranslatedArticle(language: string, slug: string): TranslatedArticle | undefined {
  if (!['ha', 'yo', 'ig', 'pcm'].includes(language)) return undefined;
  return TRANSLATED_ARTICLES[language as BlogLanguage].find((article) => article.slug === slug);
}
