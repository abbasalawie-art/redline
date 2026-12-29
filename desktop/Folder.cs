// The window for choosing a folder. That of the .NET Framework is a tree without an address line; this is the one of Windows itself, like "Open". The web
// engine has it as well, but there it speaks of a "site", refuses some folders, and a test could not answer it.
using System;
using System.IO;
using System.Runtime.InteropServices;
using System.Windows.Forms;

namespace Redline
{
    static class FolderWindow
    {
        const uint Folders = 0x20, OnDisk = 0x40, StayHere = 0x8, Path_ = 0x80058000;

        /// <summary>The folder chosen, or null if it was called off.</summary>
        public static string Ask(IWin32Window owner, string start)
        {
            IFileDialog d = (IFileDialog)new FileOpenDialog();
            try
            {
                uint how;
                d.GetOptions(out how);
                d.SetOptions(how | Folders | OnDisk | StayHere);
                d.SetTitle("Choose a folder");
                Guid kind = typeof(IShellItem).GUID;
                IShellItem at;
                if (SHCreateItemFromParsingName(start, IntPtr.Zero, ref kind, out at) == 0) d.SetFolder(at);
                if (Test.On)
                {
                    // All but the window itself.
                    d.GetFolder(out at);
                    string said = Test.Answer("folder: from " + NameOf(at));
                    if (string.IsNullOrEmpty(said) || SHCreateItemFromParsingName(said, IntPtr.Zero, ref kind, out at) != 0) return null;
                    return NameOf(at);
                }
                if (d.Show(owner.Handle) != 0) return null;
                d.GetResult(out at);
                return NameOf(at);
            }
            finally { Marshal.ReleaseComObject(d); }
        }

        static string NameOf(IShellItem at) { string path; at.GetDisplayName(Path_, out path); return path; }

        [DllImport("shell32.dll", CharSet = CharSet.Unicode)]
        static extern int SHCreateItemFromParsingName(string path, IntPtr bind, ref Guid kind, out IShellItem item);

        [ComImport, Guid("DC1C5A9C-E88A-4dde-A5A1-60F82A20AEF7")]
        class FileOpenDialog { }

        // In the order Windows has them: what is not used only keeps its place.
        [ComImport, Guid("42f85136-db7e-439c-85f1-e4075d135fc8"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
        interface IFileDialog
        {
            [PreserveSig] int Show(IntPtr owner);
            void SetFileTypes(uint n, IntPtr types);
            void SetFileTypeIndex(uint i);
            void GetFileTypeIndex(out uint i);
            void Advise(IntPtr events, out uint cookie);
            void Unadvise(uint cookie);
            void SetOptions(uint how);
            void GetOptions(out uint how);
            void SetDefaultFolder(IShellItem at);
            void SetFolder(IShellItem at);
            void GetFolder(out IShellItem at);
            void GetCurrentSelection(out IShellItem at);
            void SetFileName([MarshalAs(UnmanagedType.LPWStr)] string name);
            void GetFileName([MarshalAs(UnmanagedType.LPWStr)] out string name);
            void SetTitle([MarshalAs(UnmanagedType.LPWStr)] string title);
            void SetOkButtonLabel([MarshalAs(UnmanagedType.LPWStr)] string text);
            void SetFileNameLabel([MarshalAs(UnmanagedType.LPWStr)] string text);
            void GetResult(out IShellItem at);
        }

        [ComImport, Guid("43826d1e-e718-42ee-bc55-a1e261c37bfe"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
        interface IShellItem
        {
            void BindToHandler(IntPtr bind, ref Guid what, ref Guid kind, out IntPtr got);
            void GetParent(out IShellItem parent);
            void GetDisplayName(uint how, [MarshalAs(UnmanagedType.LPWStr)] out string name);
            void GetAttributes(uint mask, out uint has);
            void Compare(IShellItem other, uint how, out int order);
        }
    }
}
