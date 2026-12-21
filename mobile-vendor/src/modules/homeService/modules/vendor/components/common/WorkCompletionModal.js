// @native
import { Button, Div, H3, Li, P, Span, Ul } from "@/dom/elements";
import { Img } from "@/dom/media";
import { Input } from "@/dom/forms";
import React, { useState } from 'react';
import { FiX, FiTrash, FiCamera, FiCheckCircle } from "@/dom/react-icons";
import { toast } from "@/dom/toast";
import { motion, AnimatePresence } from "@/dom/motion";
import flutterBridge from "@/modules/homeService/utils/flutterBridge";
import { compressImageToDataUrl } from "@/modules/homeService/utils/imageCompression";
import { FaRupeeSign } from "@/dom/react-icons";

const WorkCompletionModal = ({ isOpen, onClose, job, onComplete, loading }) => {
  const [workPhotos, setWorkPhotos] = useState([]);
  const [isUploading, setIsUploading] = useState(false);
  const cameraInputRef = React.useRef(null);

  const handleNativeCamera = async () => {
    try {
      setIsUploading(true);
      const file = await flutterBridge.openCamera();
      if (file) {
        const dataUrl = await compressImageToDataUrl(file);
        setWorkPhotos(prev => [...prev, dataUrl]);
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
      setWorkPhotos(prev => [...prev, ...urls]);
      setIsUploading(false);
    });
  };

  const handleRemovePhoto = (index) => {
    setWorkPhotos(prev => prev.filter((_, i) => i !== index));
    flutterBridge.hapticFeedback('light');
  };

  const calculateTotal = () => {
    // For Plan Benefit, user only pays for Extra Charges
    if (job?.paymentMethod === 'plan_benefit') {
      return job?.extraChargesTotal || 0;
    }

    // For normal bookings, prefer finalAmount (even if 0)
    if (typeof job?.finalAmount === 'number') {
      return job.finalAmount;
    }

    return ((job?.basePrice || 0) + (job?.tax || 0) - (job?.discount || 0));
  };

  const handleSubmit = () => {
    if (workPhotos.length === 0) {
      toast.error('At least one photo from camera is mandatory');
      flutterBridge.hapticFeedback('error');
      return;
    }
    onComplete(workPhotos);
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
                  <H3 className="text-lg font-bold text-gray-900 leading-tight">Complete Work</H3>
                  <P className="text-[10px] text-emerald-600 font-bold uppercase tracking-wider mt-0.5">Final Step</P>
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
                <P className="text-xs text-gray-500 font-medium leading-normal">
                  Please upload proof of work from your camera to confirm completion.
                </P>

                {/* Photo Upload Section */}
                <Div>
                  <Div className="flex justify-between items-center mb-2">
                    <P className="text-[11px] font-bold text-gray-400 uppercase tracking-wide">Work Photos <Span className="text-red-500 font-bold">(Mandatory)</Span></P>
                    <Span className="text-[9px] bg-red-50 text-red-500 px-1.5 py-0.5 rounded font-bold">
                      {workPhotos.length}/5 (Min 1)
                    </Span>
                  </Div>

                  <Div className="grid grid-cols-3 gap-2">
                    {workPhotos.map((photo, index) => (
                      <Div key={index} className="aspect-square rounded-xl bg-gray-100 border border-gray-100 relative overflow-hidden group">
                        <Img src={photo} className="w-full h-full object-cover" alt="work" />
                        <Div className="absolute inset-0 bg-black/20 opacity-0 transition-opacity" />
                        <Button
                          onClick={() => handleRemovePhoto(index)}
                          className="absolute top-1 right-1 w-5 h-5 bg-red-500 rounded-full flex items-center justify-center text-white shadow-md active:scale-90 transition-transform"
                        >
                          <FiTrash className="w-2.5 h-2.5" />
                        </Button>
                      </Div>
                    ))}

                    {workPhotos.length < 5 && (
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
                    ref={cameraInputRef}
                    onChange={handlePhotoUpload}
                    className="hidden"
                  />

                  {isUploading && <P className="text-orange-500 text-[10px] font-bold mt-1.5 ml-1 animate-pulse">Uploading photos...</P>}
                </Div>

                {/* Quality Checklist */}
                <Div className="bg-emerald-50/50 p-3 rounded-xl border border-emerald-100">
                  <Div className="flex items-center gap-1.5 text-emerald-700 mb-1.5">
                    <FiCheckCircle className="w-4 h-4" />
                    <Span className="font-bold text-xs">Quality Checklist</Span>
                  </Div>
                  <Ul className="space-y-1">
                    {[
                      'Double checked the results',
                      'Cleaned up work area',
                      'Customer satisfaction confirmed'
                    ].map((item, i) => (
                      <Li key={i} className="flex items-center gap-1.5 text-[11px] font-medium text-gray-600">
                        <Span className="w-1.5 h-1.5 rounded-full bg-emerald-400 shrink-0" />
                        {item}
                      </Li>
                    ))}
                  </Ul>
                </Div>

                {/* Payment Info */}
                <Div className="bg-gray-50 rounded-xl p-2.5 border border-gray-100 flex items-center justify-between">
                  <Div>
                    <P className="text-[10px] font-bold text-gray-400 uppercase">Total Bill Value</P>
                    <P className="text-base font-bold text-gray-800">₹{calculateTotal().toFixed(2)}</P>
                  </Div>
                  <Div className="w-8 h-8 rounded-full bg-white border border-gray-100 flex items-center justify-center text-emerald-600 shadow-sm">
                    <FaRupeeSign className="w-4 h-4" />
                  </Div>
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
                    className="py-2.5 rounded-xl font-bold text-xs text-white shadow-md shadow-emerald-500/20 active:scale-95 transition-all disabled:opacity-50 disabled:active:scale-100"
                    style={{ background: 'linear-gradient(135deg, #10B981 0%, #059669 100%)' }}
                  >
                    {loading ? 'Confirming...' : 'Complete Work'}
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

export default WorkCompletionModal;
