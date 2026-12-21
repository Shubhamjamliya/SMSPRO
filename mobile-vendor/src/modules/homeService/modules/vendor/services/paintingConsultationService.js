import api from "@/modules/homeService/services/api";

export const acceptConsultation = async (id) => {
  const response = await api.put(`/vendors/painting-consultations/${id}/accept`);
  return response.data;
};

export const declineConsultation = async (id) => {
  const response = await api.put(`/vendors/painting-consultations/${id}/decline`);
  return response.data;
};

