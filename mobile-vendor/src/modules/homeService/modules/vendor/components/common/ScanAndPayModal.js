import { Button, Div, H2, P, Span } from "@/dom/elements";
import { Img } from "@/dom/media";
import React, { useState } from 'react';
import { FiCheckCircle, FiPlus } from "@/dom/react-icons";
import { MdQrCode } from "@/dom/react-icons";

const ScanAndPayModal = ({
  isOpen,
  onClose,
  qrImageUrl,
  amount,
  onCheckStatus
}) => {
  const [isZoomed, setIsZoomed] = useState(false);

  if (!isOpen) return null;

  return (
    <>
      <Div className="fixed inset-0 z-[200] flex items-center justify-center p-4 bg-black/80 backdrop-blur-md">
        <Div className="bg-white w-full max-w-sm rounded-[2.5rem] overflow-hidden shadow-2xl relative animate-in zoom-in-95 duration-200">
          <Div className="p-8 pb-4 text-center">
            <Div className="w-12 h-12 bg-orange-50 text-orange-600 rounded-full flex items-center justify-center mx-auto mb-3">
              <MdQrCode className="w-6 h-6" />
            </Div>
            <H2 className="text-xl font-black text-gray-900 mb-1">Scan & Pay</H2>
            <P className="text-xs text-gray-500 mb-4 font-medium">
              Pay <Span className="font-black text-gray-900">₹{amount.toFixed(2)}</Span>
            </P>

            <Div
              className="bg-gray-50 rounded-3xl overflow-hidden mb-6 border border-gray-100 shadow-inner transition-transform active:scale-95 cursor-zoom-in relative group"
              onClick={() => setIsZoomed(true)}
            >
              <Img
                src={qrImageUrl}
                alt="Payment QR"
                className="w-full h-auto max-h-[400px] mx-auto mix-blend-multiply object-contain block"
              />
              <Div className="absolute inset-0 bg-black/0 transition-colors flex items-center justify-center">
                <Span className="opacity-0 text-[10px] font-bold text-gray-600 bg-white/90 px-3 py-1.5 rounded-full shadow-sm border border-gray-100">Click to Full Screen</Span>
              </Div>
            </Div>

            <Div className="space-y-3">
              <Button
                onClick={onCheckStatus}
                className="w-full py-4 bg-gray-900 text-white rounded-2xl font-bold shadow-lg active:scale-95 transition-all flex items-center justify-center gap-2"
              >
                <FiCheckCircle className="w-5 h-5" />
                Paid? Check Status
              </Button>

              <Button
                onClick={onClose}
                className="w-full py-3 text-gray-500 font-bold transition-colors text-sm"
              >
                Cancel
              </Button>
            </Div>
          </Div>
        </Div>
      </Div>

      {/* Fullscreen Zoom */}
      {isZoomed && (
        <Div
          className="fixed inset-0 z-[300] bg-black/95 backdrop-blur-3xl flex flex-col items-center justify-center p-4 animate-in fade-in duration-300"
          onClick={() => setIsZoomed(false)}
        >
          <Div className="relative w-full max-w-xl flex flex-col items-center animate-in zoom-in-95 duration-300">
            <Div className="bg-white p-4 rounded-[2rem] shadow-2xl w-full mb-6 text-center">
               <Img
                src={qrImageUrl}
                alt="Zoomed QR"
                className="w-full h-auto max-h-[80vh] object-contain rounded-xl block mx-auto"
              />
            </Div>

            <Div className="text-center text-white mb-8">
              <P className="text-2xl font-black mb-1">Scan to Pay</P>
              <P className="text-gray-400 font-black text-xl">₹{amount.toFixed(2)}</P>
            </Div>

            <Button
              className="px-8 py-3 bg-white text-black rounded-full font-black flex items-center gap-2 active:scale-95 transition-transform shadow-xl"
              onClick={() => setIsZoomed(false)}
            >
              CLOSE
            </Button>
          </Div>
        </Div>
      )}
    </>
  );
};

export default ScanAndPayModal;
