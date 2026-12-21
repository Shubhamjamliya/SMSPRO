// @native
import { Button, Div, H3, H4, P, Span } from "@/dom/elements";
import { Img } from "@/dom/media";
import { Input } from "@/dom/forms";
import React, { useState } from 'react';
import { FiX, FiTrash, FiCamera, FiCheckCircle, FiAlertCircle } from "@/dom/react-icons";
import { toast } from "@/dom/toast";
import { motion, AnimatePresence } from "@/dom/motion";
import flutterBridge from "@/modules/homeService/utils/flutterBridge";
import { compressImageToDataUrl } from "@/modules/homeService/utils/imageCompression";

const ReachedPhotoModal = ({ isOpen, onClose, onComplete, loading }) => {
  const [photos, setPhotos] = useState([]);
  const [isUploading, setIsUploading] = useState(false);
  const cameraInputRef = React.useRef(null);

  const handleNativeCamera = async () => {
    try {
      setIsUploading(true);
      // This is a selfie of the vendor themselves (wearing safety gear at the customer's
      // location — see the instructions above), not a photo of the site, so it should default to
      // the front camera. See flutterBridge.openCamera's own comment — the native app must read
      // this `facing` hint for it to actually take effect.
      const file = await flutterBridge.openCamera({ facing: 'front' });
      if (file) {
        const dataUrl = await compressImageToDataUrl(file);
        setPhotos(prev => [...prev, dataUrl]);
        setIsUploading(false);
        flutterBridge.hapticFeedback('success');
      } else {
        setIsUploading(false);
      }
    } catch (error) {
      console.error('Native camera failed:', error);
      setIsUploading(false);
    }
  };

  const handlePhotoUpload = (e) => {
    const files = Array.from(e.target.files);
    if (files.length === 0) return;

    setIsUploading(true);
    Promise.all(files.map(file => compressImageToDataUrl(file))).then(urls => {
      setPhotos(prev => [...prev, ...urls]);
      setIsUploading(false);
    });
  };

  const handleRemovePhoto = (index) => {
    setPhotos(prev => prev.filter((_, i) => i !== index));
    flutterBridge.hapticFeedback('light');
  };

  const handleSubmit = () => {
    if (photos.length === 0) {
      toast.error('Please upload at least one photo before proceeding');
      flutterBridge.hapticFeedback('error');
      return;
    }
    onComplete(photos);
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <Div className="fixed inset-0 z-[9999] flex items-center justify-center p-4">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="absolute inset-0 bg-black/60 backdrop-blur-sm"
          />
          <motion.div
            initial={{ scale: 0.9, opacity: 0, y: 20 }}
            animate={{ scale: 1, opacity: 1, y: 0 }}
            exit={{ scale: 0.9, opacity: 0, y: 20 }}
            className="bg-white w-full max-w-xs rounded-[20px] shadow-2xl relative z-10 overflow-hidden"
          >
            <Div className="flex flex-col max-h-[85vh]">
              {/* Header */}
              <Div className="px-5 pt-5 pb-2 flex justify-between items-start flex-shrink-0">
                <Div>
                  <H3 className="text-lg font-bold text-gray-900 leading-tight">Verify Arrival</H3>
                  <P className="text-[10px] text-orange-600 font-bold uppercase tracking-wider mt-0.5">Safety & Checklist</P>
                </Div>
                <Button
                  onClick={onClose}
                  className="p-1 rounded-lg transition-colors text-gray-400 active:scale-95"
                >
                  <FiX className="w-5 h-5" />
                </Button>
              </Div>

              {/* Scrollable Content */}
              <Div className="px-5 pb-3 space-y-3 overflow-y-auto custom-scrollbar flex-1">
                {/* Safety Banner */}
                <Div className="bg-amber-50 border border-amber-200/60 rounded-xl p-2.5 flex items-start gap-2 shadow-sm">
                  <FiAlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                  <Div>
                    <H4 className="font-bold text-amber-900 text-xs">Safety Protocol Required</H4>
                    <P className="text-[10px] font-bold text-amber-800 uppercase mt-0.5 tracking-wider">
                      Please wear gloves and mask
                    </P>
                  </Div>
                </Div>

                <P className="text-xs text-gray-500 font-medium leading-normal">
                  Please upload a photo showing you at the customer's location wearing your safety gear.
                </P>

                {/* Photo Upload Section */}
                <Div>
                  <Div className="flex justify-between items-center mb-2">
                    <P className="text-[11px] font-bold text-gray-400 uppercase tracking-wide">Arrival Photos <Span className="text-red-500 font-bold">(Mandatory)</Span></P>
                    <Span className="text-[9px] bg-red-50 text-red-500 px-1.5 py-0.5 rounded font-bold">
                      {photos.length}/5 (Min 1)
                    </Span>
                  </Div>

                  <Div className="grid grid-cols-3 gap-2">
                    {photos.map((photo, index) => (
                      <Div key={index} className="aspect-square rounded-xl bg-gray-100 border border-gray-100 relative overflow-hidden group">
                        <Img src={photo} className="w-full h-full object-cover" alt="arrival" />
                        <Div className="absolute inset-0 bg-black/20 opacity-0 transition-opacity" />
                        <Button
                          onClick={() => handleRemovePhoto(index)}
                          className="absolute top-1 right-1 w-5 h-5 bg-red-500 rounded-full flex items-center justify-center text-white shadow-md active:scale-90 transition-transform"
                        >
                          <FiTrash className="w-2.5 h-2.5" />
                        </Button>
                      </Div>
                    ))}

                    {photos.length < 5 && (
                      <Button
                        type="button"
                        onClick={() => {
                          if (flutterBridge.isFlutter) {
                            handleNativeCamera();
                          } else {
                            cameraInputRef.current?.click();
                          }
                        }}
                        className="aspect-square rounded-xl bg-gray-50 border-2 border-dashed border-gray-200 flex flex-col items-center justify-center text-gray-400 cursor-pointer active:scale-95 transition-all p-1"
                      >
                        <FiCamera className="w-5 h-5 mb-0.5" />
                        <Span className="text-[9px] font-bold uppercase leading-tight text-center">Camera Only</Span>
                      </Button>
                    )}
                  </Div>

                  <Input
                    type="file"
                    accept="image/*"
                    // A selfie of the vendor, not a photo of the site (see the instructions
                    // above) — capture="user" defaults the phone's native camera UI to the front
                    // lens instead of the back one. Only reached when flutterBridge.isFlutter is
                    // false (see the button's onClick above); the Flutter native path uses its
                    // own openCamera({ facing: 'front' }) call instead.
                    capture="user"
                    ref={cameraInputRef}
                    onChange={handlePhotoUpload}
                    className="hidden"
                  />

                  {isUploading && <P className="text-orange-500 text-[10px] font-bold mt-1.5 ml-1 animate-pulse">Uploading photos...</P>}
                </Div>
              </Div>

              {/* Action Buttons (Fixed at Bottom) */}
              <Div className="px-5 py-3.5 bg-white border-t border-gray-100 flex-shrink-0">
                <Div className="grid grid-cols-2 gap-2.5">
                  <Button
                    onClick={onClose}
                    className="py-2.5 rounded-xl border border-gray-200 font-bold text-xs text-gray-600 transition-colors active:scale-95"
                  >
                    Cancel
                  </Button>
                  <Button
                    onClick={handleSubmit}
                    disabled={loading || isUploading}
                    className="py-2.5 rounded-xl font-bold text-xs text-white shadow-md shadow-orange-500/20 active:scale-95 transition-all disabled:opacity-50 disabled:active:scale-100"
                    style={{ background: 'linear-gradient(135deg, #F97316 0%, #EA580C 100%)' }}
                  >
                    {loading ? 'Confirming...' : 'Verify Arrival'}
                  </Button>
                </Div>
              </Div>
            </Div>
          </motion.div>
        </Div>
      )}
    </AnimatePresence>
  );
};

export default ReachedPhotoModal;
