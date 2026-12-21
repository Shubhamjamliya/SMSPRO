// @native
import { FileReader } from "@/dom/browser";
import { Button, Div, H3, Label, P, Span } from "@/dom/elements";
import { Form, Input, Textarea } from "@/dom/forms";
import { Img } from "@/dom/media";
import React, { useState, useEffect } from 'react';
import { FiX, FiCamera, FiCheck, FiInfo, FiTrash, FiCreditCard } from "@/dom/react-icons";
import { motion, AnimatePresence } from "@/dom/motion";
import { vendorTheme as themeColors } from "@/modules/homeService/theme";
import { toast } from "@/dom/toast";
import { FaRupeeSign } from "@/dom/react-icons";

const WorkerPaymentModal = ({ isOpen, onClose, workerName, amountDue = 0, onConfirm, loading }) => {
  const [amount, setAmount] = useState('');
  const [transactionId, setTransactionId] = useState('');
  const [notes, setNotes] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('hand_to_hand'); // Default as per request
  const [screenshot, setScreenshot] = useState(null);
  const [isUploading, setIsUploading] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setAmount('');
      setTransactionId('');
      setNotes('');
      setPaymentMethod('hand_to_hand');
      setScreenshot(null);
    }
  }, [isOpen]);

  const handleFileUpload = (e) => {
    const file = e.target.files[0];
    if (!file) return;

    if (file.size > 5 * 1024 * 1024) {
      toast.error('File size should be less than 5MB');
      return;
    }

    setIsUploading(true);
    const reader = new FileReader();
    reader.onloadend = () => {
      setScreenshot(reader.result);
      setIsUploading(false);
    };
    reader.onerror = () => {
      toast.error('Failed to read file');
      setIsUploading(false);
    };
    reader.readAsDataURL(file);
  };

  const handleRemoveScreenshot = () => {
    setScreenshot(null);
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!amount || isNaN(amount) || parseFloat(amount) <= 0) {
      toast.error('Please enter a valid amount');
      return;
    }

    // Process payment recording
    onConfirm({
      amount: parseFloat(amount),
      notes,
      transactionId,
      screenshot,
      paymentMethod
    });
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
            className="bg-white w-full max-w-md rounded-[32px] shadow-2xl relative z-10 overflow-hidden"
          >
            {/* Header */}
            <Div className="px-8 pt-8 pb-4 flex justify-between items-start">
              <Div>
                <H3 className="text-2xl font-black text-gray-900 leading-tight">Worker Payout</H3>
                <P className="text-xs text-green-600 font-bold uppercase tracking-wider mt-1">Record Payment</P>
              </Div>
              <Button
                onClick={onClose}
                className="p-2 rounded-xl transition-colors text-gray-400 active:scale-95"
              >
                <FiX className="w-6 h-6" />
              </Button>
            </Div>

            <Form onSubmit={handleSubmit} className="px-8 pb-8 space-y-5 max-h-[80vh] overflow-y-auto custom-scrollbar">
              {/* Worker Info */}
              <Div className="bg-gray-50 rounded-2xl p-4 border border-gray-100 flex items-center gap-4">
                <Div className="w-12 h-12 rounded-2xl bg-white border border-gray-100 flex items-center justify-center text-green-600 shadow-sm">
                  <FaRupeeSign className="w-6 h-6" />
                </Div>
                <Div>
                  <P className="text-[10px] font-bold text-gray-400 uppercase tracking-widest">Paying To</P>
                  <P className="text-base font-bold text-gray-800">{workerName || 'Assigned Worker'}</P>
                </Div>
              </Div>

              {/* Amount Input */}
              <Div>
                <Label className="block text-xs font-bold text-gray-400 uppercase tracking-widest mb-2 ml-1">Payout Amount</Label>
                <Div className="relative">
                  <Span className="absolute left-4 top-1/2 -translate-y-1/2 text-lg font-bold text-gray-400">₹</Span>
                  <Input
                    type="number"
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    placeholder="0.00"
                    required
                    className="w-full pl-10 pr-4 py-4 bg-gray-50 border border-gray-200 rounded-2xl focus:outline-none focus:ring-2 focus:ring-green-500/20 focus:border-green-500 transition-all font-bold text-xl"
                  />
                </Div>
              </Div>

              {/* Payment Method Selector */}
              <Div>
                <Label className="block text-xs font-bold text-gray-400 uppercase tracking-widest mb-3 ml-1">Payment Mode</Label>
                <Div className="grid grid-cols-2 gap-3">
                  <Button
                    type="button"
                    onClick={() => setPaymentMethod('hand_to_hand')}
                    className={`py-3 rounded-xl text-xs font-bold border-2 transition-all ${paymentMethod === 'hand_to_hand'
                      ? 'bg-green-50 border-green-500 text-green-700'
                      : 'bg-white border-gray-100 text-gray-500'
                      }`}
                  >
                    Hand to Hand (Cash)
                  </Button>
                  <Button
                    type="button"
                    onClick={() => setPaymentMethod('online')}
                    className={`py-3 rounded-xl text-xs font-bold border-2 transition-all ${paymentMethod === 'online'
                      ? 'bg-orange-50 border-orange-500 text-orange-700'
                      : 'bg-white border-gray-100 text-gray-500'
                      }`}
                  >
                    Online / Transfer
                  </Button>
                </Div>
              </Div>

              {/* Transaction ID */}
              <Div>
                <Label className="block text-xs font-bold text-gray-400 uppercase tracking-widest mb-2 ml-1">
                  {paymentMethod === 'hand_to_hand' ? 'Reference (Optional)' : 'Transaction ID'}
                </Label>
                <Div className="relative">
                  <FiCreditCard className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400" />
                  <Input
                    type="text"
                    value={transactionId}
                    onChange={(e) => setTransactionId(e.target.value)}
                    placeholder={paymentMethod === 'hand_to_hand' ? "e.g. Paid in cash" : "Enter trans ID"}
                    className="w-full pl-11 pr-4 py-3 bg-gray-50 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-green-500/20 focus:border-green-500 transition-all text-sm font-medium"
                  />
                </Div>
              </Div>

              {/* Screenshot Upload */}
              <Div>
                <Label className="block text-xs font-bold text-gray-400 uppercase tracking-widest mb-2 ml-1">Payment Screenshot</Label>
                {screenshot ? (
                  <Div className="relative aspect-video rounded-2xl overflow-hidden border border-gray-200 group">
                    <Img src={screenshot} alt="Payment Proof" className="w-full h-full object-cover" />
                    <Div className="absolute inset-0 flex items-center justify-center">
                      <Button
                        type="button"
                        onClick={handleRemoveScreenshot}
                        className="p-3 bg-red-500 text-white rounded-full shadow-lg active:scale-90 transition-transform"
                      >
                        <FiTrash className="w-5 h-5" />
                      </Button>
                    </Div>
                  </Div>
                ) : (
                  <Label className="w-full h-24 rounded-2xl border-2 border-dashed border-gray-200 bg-gray-50 flex flex-col items-center justify-center gap-1 cursor-pointer transition-all group">
                    <Input type="file" accept="image/*" onChange={handleFileUpload} className="hidden" />
                    <FiCamera className={`w-6 h-6 ${isUploading ? 'animate-bounce text-green-500' : 'text-gray-400'}`} />
                    <Span className="text-[10px] font-bold text-gray-400 uppercase tracking-widest">
                      {isUploading ? 'Uploading...' : 'Click to Upload'}
                    </Span>
                  </Label>
                )}
              </Div>

              {/* Notes */}
              <Div>
                <Label className="block text-xs font-bold text-gray-400 uppercase tracking-widest mb-2 ml-1">Payment Details / Notes</Label>
                <Textarea
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Any extra details about the payment..."
                  rows="2"
                  className="w-full px-4 py-3 bg-gray-50 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-green-500/20 focus:border-green-500 transition-all text-sm font-medium"
                />
              </Div>

              {/* Action Buttons */}
              <Div className="grid grid-cols-2 gap-3 pt-2">
                <Button
                  type="button"
                  onClick={onClose}
                  className="py-4 rounded-xl border border-gray-200 font-bold text-gray-600 transition-colors active:scale-95"
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  disabled={loading || isUploading}
                  className="py-4 rounded-xl font-bold text-white shadow-lg active:scale-95 transition-all disabled:opacity-50"
                  style={{
                    background: 'linear-gradient(135deg, #10B981 0%, #059669 100%)',
                    boxShadow: '0 8px 16px -4px rgba(16, 185, 129, 0.4)'
                  }}
                >
                  {loading ? 'Recording...' : 'Pay & Complete'}
                </Button>
              </Div>
            </Form>
          </motion.div>
        </Div>
      )}
    </AnimatePresence>
  );
};

export default WorkerPaymentModal;
