# naam | zoekpatroon in Overture Places | verwachte plek (lat, lon) | soort | verstuurt | ontvangt
C = '''
APM Terminals Maasvlakte II|apm terminals maas|51.957,4.005|haven|container|container
ECT Delta Terminal|ect delta terminal|51.955,4.050|haven|container|container
Rotterdam World Gateway|rotterdam world gateway|51.950,4.010|haven|container|container
Shell Pernis|shell pernis|51.885,4.385|raffinaderij|brandstof,chemie|chemie
Vopak Botlek|vopak terminal chem|51.870,4.290|tankopslag|chemie,brandstof|chemie
ExxonMobil Botlek|exxonmobil nederland raff|51.870,4.270|raffinaderij|brandstof,chemie|chemie
Royal FloraHolland Aalsmeer|floraholland aalsmeer|52.2570,4.7860|veiling|bloemen|bloemen
Royal FloraHolland Naaldwijk|royal floraholland|51.999,4.235|veiling|bloemen|bloemen
Royal FloraHolland Rijnsburg|floraholland rijnsburg|52.195,4.450|veiling|bloemen|bloemen
Plantion|plantion|52.045,5.620|veiling|bloemen|bloemen
Heineken Zoeterwoude|heineken|52.143,4.520|brouwerij|bier|graan,pallets
Heineken Den Bosch|heineken|51.700,5.325|brouwerij|bier|graan,pallets
Grolsch|grolsch|52.207,6.825|brouwerij|bier|graan,pallets
Swinkels Family Brewers|bavaria|51.517,5.590|brouwerij|bier|graan,pallets
Tata Steel IJmuiden|tata steel|52.476,4.630|staalfabriek|staal|machines,bulk
ASML|asml veldhoven|51.407,5.418|hightech|hightech|hightech,elektronica
DAF Trucks|daf trucks n|51.433,5.503|fabriek|machines|staal,onderdelen
VDL Nedcar|vdl nedcar|51.030,5.830|fabriek|onderdelen,machines|staal,onderdelen
Albert Heijn DC Zaandam|albert heijn d|52.446,4.800|distributie|supermarkt|zuivel,bier,groente,pallets
Albert Heijn DC Delfgauw|albert heijn d|52.005,4.400|distributie|supermarkt|zuivel,groente,vlees,bier
Albert Heijn DC Geldermalsen|albert heijn|51.885,5.275|distributie|supermarkt|zuivel,groente,diepvries
Albert Heijn DC Tilburg|albert heijn d|51.580,5.010|distributie|supermarkt|vlees,bier,diepvries
Albert Heijn DC Zwolle|albert heijn|52.520,6.060|distributie|supermarkt|zuivel,vlees,pallets
Jumbo DC Veghel|jumbo d.*|51.605,5.530|distributie|supermarkt|zuivel,vlees,bier,groente
Jumbo DC Woerden|jumbo dc woerden|52.090,4.870|distributie|supermarkt|groente,bier,zuivel
Jumbo DC Breda|jumbo dc breda|51.600,4.720|distributie|supermarkt|groente,diepvries
Jumbo DC Elst|jumbo|51.910,5.840|distributie|supermarkt|zuivel,groente
Jumbo DC Beilen|jumbo|52.860,6.500|distributie|supermarkt|zuivel,vlees
Lidl DC Heerenveen|lidl d.*heer|52.950,5.950|distributie|supermarkt|zuivel,diepvries,groente
Lidl DC Weert|lidl d.*weert|51.245,5.690|distributie|supermarkt|vlees,groente
Lidl DC Waddinxveen|lidl d|52.035,4.640|distributie|supermarkt|groente,zuivel
Aldi DC Roosendaal|aldi d.*roos|51.530,4.440|distributie|supermarkt|diepvries,bier
PLUS DC Ittervoort|plus retail d|51.170,5.830|distributie|supermarkt|vlees,zuivel
HEMA DC Utrecht|hema d|52.110,5.050|distributie|pallets|pallets,container
Action DC Zwaagdijk|action|52.700,5.130|distributie|pallets|container,pallets
Action DC Echt|action service|51.100,5.870|distributie|pallets|container,pallets
bol Waalwijk|bol\\.com|51.690,5.050|distributie|pakketten|elektronica,pallets,container
Coolblue Tilburg|coolblue|51.575,5.015|distributie|elektronica,pakketten|elektronica,container
Wehkamp Zwolle|wehkamp dist|52.530,6.120|distributie|pakketten|pallets,elektronica
Zalando Bleiswijk|zalando log|52.020,4.550|distributie|pakketten|pallets,container
PostNL Utrecht|postnl.*(sort|kantoor|pakketten)|52.110,5.040|post|pakketten|pakketten
PostNL Zwolle|postnl.*(sort|depot|pakketten)|52.530,6.080|post|pakketten|pakketten
PostNL Kolham|postnl|53.180,6.750|post|pakketten|pakketten
PostNL Waddinxveen|postnl|52.040,4.630|post|pakketten|pakketten
DHL Eindhoven|dhl.*eindhoven|51.450,5.400|post|pakketten|pakketten
DHL Schiphol|dhl|52.290,4.770|post|pakketten,elektronica|pakketten,bloemen
Schiphol Cargo|schiphol cargo|52.290,4.770|luchthaven|elektronica,bloemen,hightech|bloemen,hightech,elektronica
IKEA Delft|ikea|52.003,4.378|winkel|meubels|meubels,container
IKEA Amsterdam|ikea|52.300,4.940|winkel|meubels|meubels
IKEA Groningen|ikea|53.200,6.580|winkel|meubels|meubels
IKEA Zwolle|ikea|52.500,6.120|winkel|meubels|meubels
IKEA Duiven|ikea|51.960,6.000|winkel|meubels|meubels
IKEA Hengelo|ikea|52.270,6.760|winkel|meubels|meubels
IKEA Heerlen|ikea|50.880,5.950|winkel|meubels|meubels
IKEA Breda|ikea|51.580,4.720|winkel|meubels|meubels
FrieslandCampina Leeuwarden|frieslandcampina|53.200,5.760|zuivelfabriek|zuivel|melk
FrieslandCampina Veghel|frieslandcampina|51.610,5.540|zuivelfabriek|zuivel|melk
FrieslandCampina Lochem|frieslandcampina|52.170,6.420|zuivelfabriek|zuivel|melk
FrieslandCampina Beilen|frieslandcampina|52.860,6.520|zuivelfabriek|zuivel,melk|melk
Royal A-ware Heerenveen|a-ware|52.970,5.930|zuivelfabriek|zuivel|melk
DOC Kaas Hoogeveen|doc kaas|52.720,6.500|zuivelfabriek|zuivel|melk
Vreugdenhil Barneveld|vreugdenhil dairy|52.140,5.590|zuivelfabriek|zuivel|melk
McCain Lelystad|mccain lely|52.520,5.480|voedsel|diepvries|aardappelen
McCain Lewedorp|mccain|51.490,3.760|voedsel|diepvries|aardappelen
Aviko Steenderen|aviko|52.065,6.190|voedsel|diepvries|aardappelen
Farm Frites Oudenhoorn|farm frites|51.830,4.190|voedsel|diepvries|aardappelen
Lamb Weston Kruiningen|lamb weston|51.450,4.040|voedsel|diepvries|aardappelen
Cosun Beet Dinteloord|cosun|51.640,4.400|suikerfabriek|pallets,bulk|bieten
Cosun Beet Vierverlaten|cosun|53.210,6.500|suikerfabriek|pallets,bulk|bieten
Yara Sluiskil|yara sluiskil|51.280,3.850|chemie|kunstmest,chemie|chemie
Dow Terneuzen|dow |51.335,3.790|chemie|chemie|chemie
Vopak Vlissingen|vopak terminal vl|51.450,3.700|tankopslag|brandstof,chemie|chemie
Kloosterboer Vlissingen|kloosterboer|51.450,3.700|haven|groente,diepvries,container|diepvries,container
Chemelot Geleen|chemelot|50.970,5.800|chemie|chemie,kunstmest|chemie
Rockwool Roermond|rockwool|51.180,5.970|fabriek|bouw|bulk
Sappi Maastricht|sappi|50.860,5.690|papierfabriek|papier|chemie,papier
Vion Boxtel|vion|51.580,5.330|vleesverwerker|vlees|pallets
ForFarmers Lochem|forfarmers|52.160,6.410|veevoer|veevoer|graan
Agrifirm Meppel|agrifirm|52.700,6.190|veevoer|veevoer|graan
Agrifirm Veghel|agrifirm feed|51.600,5.530|veevoer|veevoer|graan
Wavin Hardenberg|wavin|52.570,6.620|fabriek|bouw|chemie
Groningen Seaports Eemshaven|eemshaven|53.440,6.830|haven|windmolen,machines|windmolen,staal,machines
Chemiepark Delfzijl|chemie.*delfzijl|53.320,6.950|chemie|chemie,bulk|chemie
Avebe Ter Apelkanaal|avebe|52.910,7.040|voedsel|pallets|aardappelen
Koninklijke Auping|auping|52.240,6.190|fabriek|meubels|staal,pallets
Bolsius Schijndel|bolsius|51.620,5.440|fabriek|pallets|chemie
Perfetti Van Melle Breda|van melle|51.610,4.740|voedsel|pallets|bulk
Nutricia Cuijk|nutricia|51.720,5.870|voedsel|pallets|melk
Remia Den Dolder|remia|52.140,5.240|voedsel|pallets|pallets
JDE Peet's Joure|douwe egberts|52.965,5.800|voedsel|pallets|container
Olam Cocoa Koog aan de Zaan|olam cocoa|52.460,4.810|voedsel|pallets|bulk,container
Cargill Bergen op Zoom|cargill|51.480,4.290|voedsel|pallets,bulk|graan
SABIC Bergen op Zoom|sabic bergen|51.500,4.270|chemie|chemie|chemie
Shell Moerdijk|shell.*moerdijk|51.690,4.580|chemie|chemie|chemie
Damen Shipyards Gorinchem|damen ship|51.830,4.940|scheepswerf|machines|staal,machines
Damen Vlissingen|damen|51.460,3.690|scheepswerf|machines|staal
Haven van Den Helder|port of den helder|52.955,4.790|haven|machines,container|machines,brandstof
DSM-Firmenich Emmen|emmtec|52.760,6.910|chemie|chemie|chemie
Parenco Renkum|parenco|51.970,5.720|papierfabriek|papier|papier
DS Smith Eerbeek|ds smith|52.100,6.060|papierfabriek|papier|papier
Visafslag Urk|vis.*urk|52.660,5.600|visafslag|vis|pallets
Agriport A7 Middenmeer|agriport|52.780,5.060|glastuinbouw|groente|pallets,machines
Royal ZON Venlo|zon fruit|51.395,6.110|veiling|groente|groente
The Greenery Barendrecht|greenery|51.860,4.520|veiling|groente|groente
FruitMasters Geldermalsen|fruitmasters|51.880,5.290|veiling|groente|groente
Apollo Vredestein Enschede|vredestein|52.215,6.860|fabriek|onderdelen|chemie
Bolletje Almelo|bolletje|52.340,6.650|voedsel|pallets|graan
Condor Group Hasselt|condor|52.590,6.100|fabriek|pallets|pallets
Philips Drachten|philips|53.100,6.090|fabriek|elektronica|onderdelen
Zeehaven Harlingen|haven.*harlingen|53.175,5.420|haven|bulk,vis|bulk,container
Efteling|efteling|51.650,5.048|evenement|evenement|evenement,supermarkt
TT Circuit Assen|tt.?circuit|52.960,6.525|evenement|evenement|evenement
RAI Amsterdam|rai amsterdam|52.341,4.888|evenement|evenement|evenement
Rotterdam Ahoy|ahoy|51.883,4.489|evenement|evenement|evenement
Jaarbeurs Utrecht|jaarbeurs|52.087,5.105|evenement|evenement|evenement
Bouwmaat Leeuwarden|bouwmaat|53.200,5.790|bouw|bouw|bouw
Bouwmaat Apeldoorn|bouwmaat|52.210,5.980|bouw|bouw|bouw
Bouwmaat Den Haag|bouwmaat|52.060,4.320|bouw|bouw|bouw
Raab Karcher Tilburg|raab karcher|51.580,5.050|bouw|bouw|bouw
Mebin Eindhoven|mebin|51.460,5.450|bouw|beton|zand
Sligro Veghel|sligro|51.610,5.550|distributie|supermarkt|bier,vlees,zuivel
Bidfood Ede|bidfood|52.040,5.640|distributie|supermarkt|diepvries,vlees
Sligro Goes|sligro goes|51.500,3.890|distributie|supermarkt|bier,groente
Zand- en Grindhandel Maasbommel|zand.*grind|51.820,5.530|bouw|zand|machines
Smals Cuijk|smals|51.720,5.860|bouw|zand|machines
'''
CITIES = '''Amsterdam|52.395,4.800|85000
Rotterdam|51.895,4.440|80000
Utrecht|52.105,5.045|82000
Den Haag|52.050,4.330|76000
Eindhoven|51.470,5.420|68000
Tilburg|51.580,5.020|60000
Venlo|51.385,6.120|52000
Arnhem|51.965,5.960|58000
Zwolle|52.525,6.070|50000
Hengelo|52.255,6.770|45000
Groningen|53.205,6.600|46000
Leeuwarden|53.190,5.760|38000
Emmen|52.770,6.930|32000
Goes|51.500,3.900|35000
Maastricht|50.870,5.720|48000
Lelystad|52.490,5.480|42000
Hoorn|52.655,5.080|44000'''
