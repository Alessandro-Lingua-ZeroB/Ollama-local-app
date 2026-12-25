using System;
using System.IO;
using System.Diagnostics;
using System.Drawing;
using System.Threading;
using System.Threading.Tasks;
using System.Windows.Forms;
using System.Reflection;
using System.Runtime.InteropServices;
using Microsoft.Web.WebView2.WinForms;
using Microsoft.Web.WebView2.Core;

static class Program {
    [DllImport("user32.dll")] static extern bool SetForegroundWindow(IntPtr handle);
    [DllImport("user32.dll")] static extern bool ShowWindow(IntPtr handle,int cmd);
    [DllImport("user32.dll")] static extern bool IsIconic(IntPtr handle);
    [DllImport("user32.dll")] static extern bool SetProcessDPIAware();
    public static readonly string Root=AppDomain.CurrentDomain.BaseDirectory;
    public static readonly string SDK=Directory.Exists(Path.Combine(Root,"desktop","sdk"))?
        Path.Combine(Root,"desktop","sdk"):Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles),
        @"Microsoft Office\root\Office16\ADDINS\Microsoft Power Query for Excel Integrated\bin");
    public static void Error(string text) {
        MessageBox.Show(text,"LamaDesk",MessageBoxButtons.OK,MessageBoxIcon.Error);
    }
    [STAThread] static void Main(){
        SetProcessDPIAware();
        bool first;
        using(var mutex=new Mutex(true,@"Local\LamaDeskDesktop",out first)){
            if(!first){
                foreach(var p in Process.GetProcessesByName("LamaDesk")){
                    if(p.MainWindowHandle==IntPtr.Zero) continue;
                    if(IsIconic(p.MainWindowHandle)) ShowWindow(p.MainWindowHandle,9);
                    SetForegroundWindow(p.MainWindowHandle);break;
                }
                return;
            }
            AppDomain.CurrentDomain.AssemblyResolve+=(s,e)=>{
                string name=new AssemblyName(e.Name).Name;
                if(name!="Microsoft.Web.WebView2.WinForms" && name!="Microsoft.Web.WebView2.Core")return null;
                return Assembly.LoadFrom(Path.Combine(SDK,name+".dll"));
            };
            Application.EnableVisualStyles();
            Application.SetCompatibleTextRenderingDefault(false);
            try{Run();}catch(Exception e){Error("Impossibile avviare LamaDesk.\n"+e.GetBaseException().Message);}
        }
    }
    [System.Runtime.CompilerServices.MethodImpl(System.Runtime.CompilerServices.MethodImplOptions.NoInlining)]
    static void Run(){
        CoreWebView2Environment.SetLoaderDllFolderPath(SDK);
        using(var form=new Desk()) Application.Run(form);
    }
}

class Desk:Form {
    const string Home="http://127.0.0.1:3210/";
    Process server;
    WebView2 web;
    bool exiting,checking,loaded,online;
    readonly TaskCompletionSource<bool> ready=new TaskCompletionSource<bool>();
    public Desk(){
        Text="LamaDesk";
        Icon=Icon.ExtractAssociatedIcon(Application.ExecutablePath);
        StartPosition=FormStartPosition.CenterScreen;
        MinimumSize=new Size(650,480);
        var screen=Screen.PrimaryScreen.WorkingArea;
        Size=new Size(Math.Min(1390,screen.Width-40),Math.Min(910,screen.Height-40));
        BackColor=Color.FromArgb(248,248,245);
        Controls.Add(new Label{Dock=DockStyle.Fill,TextAlign=ContentAlignment.MiddleCenter,
            ForeColor=Color.FromArgb(195,76,41),Font=new Font("Segoe UI",22,FontStyle.Bold),Text="LamaDesk"});
        Shown+=Initialize;
        FormClosing+=ClosingDesk;
        FormClosed+=(s,e)=>StopServer();
    }
    void StartServer(){
        if(!File.Exists(Path.Combine(Program.Root,"server.mjs")))throw new Exception("Lascia LamaDesk.exe nella cartella del progetto.");
        var node=Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles),@"nodejs\node.exe");
        var start=new ProcessStartInfo(File.Exists(node)?node:"node.exe","server.mjs --desktop"){
            WorkingDirectory=Program.Root, UseShellExecute=false, CreateNoWindow=true,
            RedirectStandardInput=true,RedirectStandardOutput=true,RedirectStandardError=true
        };
        server=new Process{StartInfo=start,EnableRaisingEvents=true};
        server.OutputDataReceived+=(s,e)=>{
            if(e.Data=="LAMADESK_READY")ready.TrySetResult(true);
            if(e.Data=="LAMADESK_ONLINE" && IsHandleCreated)BeginInvoke((Action)(()=>{
                online=true;if(loaded&&!exiting)web.CoreWebView2.PostWebMessageAsString("online");
            }));
        };
        server.Exited+=(s,e)=>{
            if(!ready.TrySetResult(false)&&!exiting&&IsHandleCreated)
                BeginInvoke((Action)(()=>{if(!exiting){exiting=true;Program.Error("Il server locale si è arrestato.");Close();}}));
        };
        server.Start();server.BeginOutputReadLine();server.BeginErrorReadLine();
    }
    async void Initialize(object sender,EventArgs args){
        try{
            StartServer();
            if(await Task.WhenAny(ready.Task,Task.Delay(10000))!=ready.Task || !ready.Task.Result)
                throw new Exception("Chiudi la precedente versione di LamaDesk sulla porta 3210 e verifica che Node.js 24 sia installato.");
            if(exiting)return;
            var profile=Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),"LamaDesk","WebView2");
            var env=await CoreWebView2Environment.CreateAsync(null,profile);
            if(exiting)return;
            web=new WebView2{Dock=DockStyle.Fill};
            Controls.Add(web);web.BringToFront();
            await web.EnsureCoreWebView2Async(env);
            if(exiting)return;
            var core=web.CoreWebView2;
            core.Settings.IsStatusBarEnabled=false;
            core.NavigationStarting+=(s,e)=>{if(!e.Uri.StartsWith(Home,StringComparison.Ordinal))e.Cancel=true;};
            core.NewWindowRequested+=(s,e)=>{e.Handled=true;};
            core.WebMessageReceived+=(s,e)=>{
                if(!checking||!e.Source.StartsWith(Home,StringComparison.Ordinal))return;
                string result=e.TryGetWebMessageAsString();
                if(result=="saved")FinishClose();
                else if(result=="busy"||result=="failed")ConfirmClose(result=="busy"?
                    "Ci sono operazioni in corso o modifiche alla repository non salvate. Uscire comunque?":
                    "Il salvataggio non è riuscito. Uscire comunque?");
            };
            core.NavigationCompleted+=(s,e)=>{
                if(!e.IsSuccess)return;
                loaded=true;
                if(online)core.PostWebMessageAsString("online");
            };
            core.Navigate(Home);
        }catch(Exception e){
            if(exiting)return;
            exiting=true;Program.Error(e.GetBaseException().Message);Close();
        }
    }
    void FinishClose(){
        exiting=true;BeginInvoke((Action)Close);
    }
    void ConfirmClose(string text){
        checking=false;
        if(MessageBox.Show(this,text,"LamaDesk",MessageBoxButtons.YesNo,MessageBoxIcon.Warning,MessageBoxDefaultButton.Button2)==DialogResult.Yes)FinishClose();
    }
    async void ClosingDesk(object sender,FormClosingEventArgs e){
        if(exiting||!loaded||e.CloseReason==CloseReason.WindowsShutDown){exiting=true;return;}
        e.Cancel=true;if(checking)return;
        checking=true;
        try{
            web.CoreWebView2.PostWebMessageAsString("close");
            await Task.Delay(5000);
        }catch{}
        if(checking&&!exiting)ConfirmClose("LamaDesk non ha confermato il salvataggio. Uscire comunque?");
    }
    void StopServer(){
        if(server==null)return;
        try{
            if(!server.HasExited){
                server.StandardInput.Close();
                if(!server.WaitForExit(3500))server.Kill();
            }
        }catch(InvalidOperationException){}finally{server.Dispose();}
    }
}
