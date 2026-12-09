#property strict
#property version   "1.10"
#property description "Read-only Exness MT5 feed for Gulsiya Gold AI Monitor. Never places trades."

input string InpEndpoint       = "https://gulsiya-gold-ai-monitor.vercel.app/api/mt5-feed";
input string InpSecret          = "PASTE_MT5_INGEST_SECRET_HERE";
input string InpGoldSymbol      = "XAUUSD";
input string InpSilverSymbol    = "XAGUSD";
input int    InpBarsToSend      = 120;
input int    InpTimerSeconds    = 1;

#define TF_COUNT 11
ENUM_TIMEFRAMES Timeframes[TF_COUNT] =
  { PERIOD_M1, PERIOD_M2, PERIOD_M3, PERIOD_M5, PERIOD_M15, PERIOD_M30,
    PERIOD_H1, PERIOD_H4, PERIOD_D1, PERIOD_W1, PERIOD_MN1 };
string TfNames[TF_COUNT] =
  { "M1", "M2", "M3", "M5", "M15", "M30", "H1", "H4", "D1", "W1", "MN1" };
datetime LastGoldBar[TF_COUNT];
datetime LastSilverBar[TF_COUNT];

string BarsToJson(MqlRates &rates[], const int count)
  {
   string out="";
   for(int i=0;i<count;i++)
     {
      if(i>0) out+=",";
      out+="{\"time\":"+IntegerToString((long)rates[i].time)
           +",\"open\":"+DoubleToString(rates[i].open,3)
           +",\"high\":"+DoubleToString(rates[i].high,3)
           +",\"low\":"+DoubleToString(rates[i].low,3)
           +",\"close\":"+DoubleToString(rates[i].close,3)+"}";
     }
   return out;
  }

bool SendFeed(const int index,const bool notify)
  {
   MqlRates gold[],silver[];
   ArraySetAsSeries(gold,false);
   ArraySetAsSeries(silver,false);
   int gc=CopyRates(InpGoldSymbol,Timeframes[index],1,InpBarsToSend,gold);
   int sc=CopyRates(InpSilverSymbol,Timeframes[index],1,InpBarsToSend,silver);
   if(gc<25||sc<25)
     {
      Print("Gulsiya: insufficient closed bars for ",TfNames[index],
            ". Check exact Exness symbols and downloaded history.");
      return false;
     }
   MqlTick gt,st;
   bool hg=SymbolInfoTick(InpGoldSymbol,gt), hs=SymbolInfoTick(InpSilverSymbol,st);
   string ticks="\"ticks\":{";
   if(hg) ticks+="\"gold\":{\"bid\":"+DoubleToString(gt.bid,3)+",\"ask\":"+DoubleToString(gt.ask,3)+",\"time_msc\":"+IntegerToString((long)gt.time_msc)+"}";
   if(hg&&hs) ticks+=",";
   if(hs) ticks+="\"silver\":{\"bid\":"+DoubleToString(st.bid,3)+",\"ask\":"+DoubleToString(st.ask,3)+",\"time_msc\":"+IntegerToString((long)st.time_msc)+"}";
   ticks+="}";
   string payload="{\"broker\":\"Exness MT5\",\"goldSymbol\":\""+InpGoldSymbol+"\",\"silverSymbol\":\""+InpSilverSymbol+"\",\"timeframe\":\""+TfNames[index]+"\",\"notify\":"+(notify?"true":"false")+","+ticks+",\"gold\":["+BarsToJson(gold,gc)+"],\"silver\":["+BarsToJson(silver,sc)+"]}";
   char post[],result[];
   StringToCharArray(payload,post,0,WHOLE_ARRAY,CP_UTF8);
   if(ArraySize(post)>0) ArrayResize(post,ArraySize(post)-1);
   string headers="Content-Type: application/json\r\nx-monitor-key: "+InpSecret+"\r\n";
   string responseHeaders="";
   ResetLastError();
   int status=WebRequest("POST",InpEndpoint,headers,12000,post,result,responseHeaders);
   if(status==-1)
     {
      Print("Gulsiya WebRequest failed. Error=",GetLastError(),
            ". Add the endpoint host to MT5: Tools > Options > Expert Advisors > Allow WebRequest.");
      return false;
     }
   string response=CharArrayToString(result,0,-1,CP_UTF8);
   if(status<200||status>=300)
     {
      Print("Gulsiya HTTP ",status,": ",response);
      return false;
     }
   Print("Gulsiya feed sent ",TfNames[index]," gold=",gc," silver=",sc," notify=",notify);
   return true;
  }

int OnInit()
  {
   if(InpSecret==""||InpSecret=="PASTE_MT5_INGEST_SECRET_HERE")
     {
      Print("Set InpSecret to the existing MT5_INGEST_SECRET from Vercel. Never share it.");
      return INIT_PARAMETERS_INCORRECT;
     }
   if(!SymbolSelect(InpGoldSymbol,true))
     {
      Print("Cannot select gold symbol ",InpGoldSymbol,". Check Market Watch symbol suffix.");
      return INIT_FAILED;
     }
   if(!SymbolSelect(InpSilverSymbol,true))
     {
      Print("Cannot select silver symbol ",InpSilverSymbol,". Check Market Watch symbol suffix.");
      return INIT_FAILED;
     }
   for(int i=0;i<TF_COUNT;i++)
     {
      LastGoldBar[i]=iTime(InpGoldSymbol,Timeframes[i],0);
      LastSilverBar[i]=iTime(InpSilverSymbol,Timeframes[i],0);
      SendFeed(i,false);
     }
   EventSetTimer(MathMax(1,InpTimerSeconds));
   Print("Gulsiya Gold AI Monitor feed started. Read-only mode; no orders are placed.");
   return INIT_SUCCEEDED;
  }

void OnTimer()
  {
   for(int i=0;i<TF_COUNT;i++)
     {
      datetime g=iTime(InpGoldSymbol,Timeframes[i],0);
      datetime s=iTime(InpSilverSymbol,Timeframes[i],0);
      if(g==0||s==0) continue;
      if(g!=LastGoldBar[i]||s!=LastSilverBar[i])
        {
         LastGoldBar[i]=g;
         LastSilverBar[i]=s;
         SendFeed(i,true);
        }
     }
  }
void OnDeinit(const int reason){EventKillTimer();}
void OnTick(){ /* Read-only data forwarder. No trading functions. */ }
